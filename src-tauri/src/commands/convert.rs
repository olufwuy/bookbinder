use super::cover::Cover;
use crate::error::AppError;
use crate::ffmpeg::chapters::{ChapterInput, Metadata, ffmetadata};
use crate::ffmpeg::concat::files_txt;
use crate::ffmpeg::pipeline::{
    EncodeArgs, ProgressLine, build_args, cover_prepare_args, encoders_have_aac_at,
    parse_progress_line, progress_payload, required_bytes,
};
use crate::ffmpeg::{ChildGuard, ffmpeg_command, run_with_timeout};
use crate::naming::{alternative_path, render_file_name, validate_output_path};
use serde::{Deserialize, Serialize};
use std::collections::VecDeque;
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard, OnceLock, PoisonError};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_shell::process::CommandEvent;

const PROGRESS_INTERVAL: Duration = Duration::from_millis(250);
const STDERR_TAIL_LINES: usize = 200;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConvertJob {
    pub chapters: Vec<ChapterInput>,
    pub metadata: Metadata,
    pub cover: Cover,
    pub output_path: String,
    pub bitrate_kbps: u32,
    pub channels: u8,
    pub allow_overwrite: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OutputCheck {
    pub exists: bool,
    pub alternative: String,
}

struct Active {
    guard: Option<ChildGuard>,
    part: PathBuf,
    tmp: Option<PathBuf>,
    cancelled: bool,
}

/// Состояние единственной активной конвертации.
#[derive(Default)]
pub struct ConvertState(Mutex<Option<Active>>);

impl ConvertState {
    fn lock(&self) -> MutexGuard<'_, Option<Active>> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Отмена: флаг, kill процесса, удаление `.part` и временной папки. Без задачи ничего не делает.
    /// Блокирует до ~2 с: на Windows файл ещё занят убитым ffmpeg.
    pub fn abort(&self) {
        let paths = self.lock().as_mut().map(|a| {
            a.cancelled = true;
            drop(a.guard.take());
            (a.part.clone(), a.tmp.clone())
        });
        // Удаляем уже без блокировки состояния, чтобы монитор не ждал.
        if let Some((part, tmp)) = paths {
            remove_retry(|| std::fs::remove_file(&part));
            if let Some(t) = tmp {
                remove_retry(|| std::fs::remove_dir_all(&t));
            }
        }
    }

    /// Освободить слот задачи. Возвращает, была ли задача отменена.
    fn release(&self) -> bool {
        self.lock().take().is_some_and(|a| a.cancelled)
    }

    fn is_cancelled(&self) -> bool {
        self.lock().as_ref().is_some_and(|a| a.cancelled)
    }
}

/// Повтор удаления до ~2 с: файл может быть ещё открыт только что убитым процессом.
fn remove_retry(mut op: impl FnMut() -> std::io::Result<()>) {
    for _ in 0..20 {
        match op() {
            Ok(()) => return,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => return,
            Err(_) => std::thread::sleep(Duration::from_millis(100)),
        }
    }
}

/// Остатки упавших запусков: папки `job-*` в кеше приложения.
pub fn cleanup_stale_jobs(cache: &Path) {
    let Ok(rd) = std::fs::read_dir(cache) else {
        return;
    };
    for e in rd.flatten() {
        let is_job = e.file_name().to_string_lossy().starts_with("job-");
        if is_job && e.file_type().is_ok_and(|t| t.is_dir()) {
            let _ = std::fs::remove_dir_all(e.path());
        }
    }
}

fn part_path(output: &Path) -> PathBuf {
    let mut s: OsString = output.as_os_str().to_owned();
    s.push(".part");
    PathBuf::from(s)
}

#[tauri::command]
pub fn suggest_output_path(
    source_folder: String,
    output_folder: Option<String>,
    template: String,
    author: String,
    title: String,
) -> Result<String, AppError> {
    let dir = match output_folder {
        Some(f) => {
            let f = PathBuf::from(f);
            if !f.is_absolute() {
                return Err(invalid("output folder must be absolute"));
            }
            f
        }
        None => {
            let src = PathBuf::from(source_folder);
            src.parent().map(Path::to_path_buf).unwrap_or(src)
        }
    };
    Ok(dir
        .join(render_file_name(&template, &author, &title))
        .to_string_lossy()
        .into_owned())
}

fn check(path: &Path, total_ms: u64, bitrate_kbps: u32) -> Result<OutputCheck, AppError> {
    validate_output_path(path)?;
    let dir = path.parent().unwrap_or(path);
    let need = required_bytes(u64::from(bitrate_kbps), total_ms);
    // Если свободное место определить нельзя, не блокируем пользователя.
    if let Ok(free) = fs4::available_space(dir)
        && free < need
    {
        return Err(AppError::new(
            "not_enough_space",
            format!("need {need} bytes, available {free}"),
        ));
    }
    Ok(OutputCheck {
        exists: path.exists(),
        alternative: alternative_path(path)?.to_string_lossy().into_owned(),
    })
}

#[tauri::command]
pub fn check_output(
    path: String,
    total_duration_ms: u64,
    bitrate_kbps: u32,
) -> Result<OutputCheck, AppError> {
    check(Path::new(&path), total_duration_ms, bitrate_kbps)
}

fn invalid(d: impl Into<String>) -> AppError {
    AppError::new("invalid_job", d)
}

fn validate_job(job: &ConvertJob) -> Result<u64, AppError> {
    if job.chapters.is_empty() {
        return Err(invalid("no chapters"));
    }
    if !(16..=192).contains(&job.bitrate_kbps) {
        return Err(invalid(format!("bad bitrate: {}", job.bitrate_kbps)));
    }
    if !matches!(job.channels, 1 | 2) {
        return Err(invalid(format!("bad channels: {}", job.channels)));
    }
    let mut total = 0u64;
    for c in &job.chapters {
        if !Path::new(&c.path).is_absolute() || c.path.contains(['\n', '\r']) {
            return Err(invalid(format!("bad chapter path: {}", c.path)));
        }
        if c.duration_ms == 0 {
            return Err(invalid(format!("zero duration: {}", c.path)));
        }
        total = total.saturating_add(c.duration_ms);
    }
    if let Cover::Image { path } | Cover::Embedded { path } = &job.cover
        && !Path::new(path).is_absolute()
    {
        return Err(invalid("cover path must be absolute"));
    }
    Ok(total)
}

/// `aac_at` только на macOS и только если он есть в сборке; проверяется один раз.
async fn pick_codec(app: &AppHandle) -> &'static str {
    static AAC_AT: OnceLock<bool> = OnceLock::new();
    if !cfg!(target_os = "macos") {
        return "aac";
    }
    let have = match AAC_AT.get() {
        Some(v) => *v,
        None => {
            let v = match ffmpeg_command(app) {
                Ok(cmd) => run_with_timeout(
                    cmd.args(["-hide_banner", "-encoders"]),
                    Duration::from_secs(15),
                    "ffmpeg",
                )
                .await
                .is_ok_and(|o| encoders_have_aac_at(&String::from_utf8_lossy(&o))),
                Err(_) => false,
            };
            *AAC_AT.get_or_init(|| v)
        }
    };
    if have { "aac_at" } else { "aac" }
}

fn write_tmp(path: &Path, content: &str) -> Result<(), AppError> {
    std::fs::write(path, content)
        .map_err(|e| AppError::new("temp_write_failed", format!("{}: {e}", path.display())))
}

/// Временная папка задачи в кеше приложения.
fn make_tmp(app: &AppHandle) -> Result<tempfile::TempDir, AppError> {
    let tmp_err = |e: String| AppError::new("temp_dir_failed", e);
    let cache = app
        .path()
        .app_cache_dir()
        .map_err(|e| tmp_err(e.to_string()))?;
    std::fs::create_dir_all(&cache).map_err(|e| tmp_err(format!("{}: {e}", cache.display())))?;
    tempfile::Builder::new()
        .prefix("job-")
        .tempdir_in(&cache)
        .map_err(|e| tmp_err(e.to_string()))
}

struct Prepared {
    tmp: tempfile::TempDir,
    files: PathBuf,
    chapters: PathBuf,
    cover: Option<PathBuf>,
}

async fn prepare(
    app: &AppHandle,
    state: &ConvertState,
    job: &ConvertJob,
) -> Result<Prepared, AppError> {
    let tmp = make_tmp(app)?;
    if let Some(a) = state.lock().as_mut() {
        a.tmp = Some(tmp.path().to_owned());
    }
    let files = tmp.path().join("files.txt");
    let chapters = tmp.path().join("chapters.txt");
    let paths: Vec<&str> = job.chapters.iter().map(|c| c.path.as_str()).collect();
    write_tmp(&files, &files_txt(&paths))?;
    write_tmp(&chapters, &ffmetadata(&job.metadata, &job.chapters))?;
    let cover = match &job.cover {
        Cover::None => None,
        Cover::Image { path } | Cover::Embedded { path } => {
            let dst = tmp.path().join("cover.jpg");
            let cmd = ffmpeg_command(app)?.args(cover_prepare_args(Path::new(path), &dst));
            run_with_timeout(cmd, Duration::from_secs(60), "ffmpeg")
                .await
                .map_err(|e| AppError::new("cover_prepare_failed", e))?;
            Some(dst)
        }
    };
    Ok(Prepared {
        tmp,
        files,
        chapters,
        cover,
    })
}

#[tauri::command]
pub async fn convert(
    app: AppHandle,
    state: State<'_, ConvertState>,
    job: ConvertJob,
) -> Result<(), AppError> {
    let total_ms = validate_job(&job)?;
    let output = PathBuf::from(&job.output_path);
    check(&output, total_ms, job.bitrate_kbps)?;
    if !job.allow_overwrite && output.exists() {
        return Err(output_exists(&output));
    }
    let part = part_path(&output);
    log::info!(
        "convert start: {} chapters, output {}",
        job.chapters.len(),
        output.display()
    );
    // Повторный запуск сразу после отмены: ждём, пока прошлая задача освободит слот.
    for _ in 0..60 {
        if !state.is_cancelled() {
            break;
        }
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
    {
        let mut slot = state.lock();
        if slot.is_some() {
            return Err(AppError::new(
                "convert_busy",
                "another conversion is running",
            ));
        }
        *slot = Some(Active {
            guard: None,
            part: part.clone(),
            tmp: None,
            cancelled: false,
        });
    }
    let res = start(&app, &state, &job, &output, &part, total_ms).await;
    // Ошибка подготовки или отмена до запуска: слот освобождается всегда.
    // Если запущен монитор, слот освободит он.
    match res {
        Ok(true) => Ok(()),
        Ok(false) => {
            state.release();
            Ok(())
        }
        Err(e) => {
            // Отмена во время подготовки может сломать подготовку: это не ошибка пользователя.
            if state.release() {
                Ok(())
            } else {
                log::error!("convert failed: {}: {}", e.code, e.detail);
                Err(e)
            }
        }
    }
}

fn output_exists(output: &Path) -> AppError {
    AppError::new("output_exists", output.display().to_string())
}

async fn start(
    app: &AppHandle,
    state: &ConvertState,
    job: &ConvertJob,
    output: &Path,
    part: &Path,
    total_ms: u64,
) -> Result<bool, AppError> {
    let prep = prepare(app, state, job).await?;
    if state.is_cancelled() {
        return Ok(false); // отмена во время подготовки: ffmpeg не запускаем
    }
    let codec = pick_codec(app).await;
    let args = build_args(&EncodeArgs {
        files_txt: &prep.files,
        chapters_txt: &prep.chapters,
        cover: prep.cover.as_deref(),
        codec,
        bitrate_kbps: job.bitrate_kbps,
        channels: job.channels,
        output: part,
    });
    let (rx, child) = ffmpeg_command(app)?
        .args(args)
        .spawn()
        .map_err(|e| AppError::new("ffmpeg_spawn_failed", e.to_string()))?;
    {
        let mut slot = state.lock();
        if let Some(a) = slot.as_mut() {
            a.guard = Some(ChildGuard::new(child));
            if a.cancelled {
                drop(a.guard.take()); // отмена пришла во время подготовки
            }
        }
    }
    // Блокируем только простой системы (экран может гаснуть); живёт до конца монитора.
    let awake = keepawake::Builder::default()
        .idle(true)
        .reason("Converting audiobook")
        .app_name("Bookbinder")
        .create()
        .map_err(|e| log::warn!("keepawake unavailable: {e}"))
        .ok();
    let (app, output, part) = (app.clone(), output.to_owned(), part.to_owned());
    let allow = job.allow_overwrite;
    tauri::async_runtime::spawn(monitor(
        app,
        rx,
        (prep.tmp, awake),
        output,
        part,
        total_ms,
        allow,
    ));
    Ok(true)
}

fn emit_error(app: &AppHandle, e: AppError) {
    let _ = app.emit(
        "convert://error",
        serde_json::json!({ "code": e.code, "detail": e.detail }),
    );
}

async fn monitor(
    app: AppHandle,
    mut rx: tauri::async_runtime::Receiver<CommandEvent>,
    hold: (tempfile::TempDir, Option<keepawake::KeepAwake>), // освобождаются при любом исходе
    output: PathBuf,
    part: PathBuf,
    total_ms: u64,
    allow_overwrite: bool,
) {
    let started = Instant::now();
    let mut last_emit: Option<Instant> = None;
    let mut stderr: VecDeque<String> = VecDeque::new();
    let mut exit_ok = false;
    let emit_progress = |us: u64| {
        let p = progress_payload(us, total_ms, started.elapsed().as_millis() as u64);
        let _ = app.emit("convert://progress", p);
    };
    while let Some(ev) = rx.recv().await {
        let mut push_err = |b: &[u8]| {
            if stderr.len() == STDERR_TAIL_LINES {
                stderr.pop_front();
            }
            stderr.push_back(String::from_utf8_lossy(b).trim_end().to_owned());
        };
        match ev {
            CommandEvent::Stdout(b) => match parse_progress_line(&String::from_utf8_lossy(&b)) {
                Some(ProgressLine::OutTimeUs(us))
                    if last_emit.is_none_or(|t| t.elapsed() >= PROGRESS_INTERVAL) =>
                {
                    last_emit = Some(Instant::now());
                    emit_progress(us);
                }
                _ => {}
            },
            CommandEvent::Stderr(b) => push_err(&b),
            CommandEvent::Error(e) => push_err(e.as_bytes()),
            CommandEvent::Terminated(p) => {
                exit_ok = p.code == Some(0);
                break;
            }
            _ => {}
        }
    }
    let state = app.state::<ConvertState>();
    // С этого момента abort() ничего не делает: если отмена пришла позже, файл всё равно будет доставлен.
    let cancelled = match state.lock().take() {
        Some(mut a) => {
            if let Some(g) = a.guard.as_mut() {
                g.disarm();
            }
            a.cancelled
        }
        None => true, // состояние сброшено при выходе из приложения
    };
    if cancelled {
        log::info!("convert cancelled");
        let _ = std::fs::remove_file(&part);
    } else if exit_ok {
        emit_progress(total_ms.saturating_mul(1000));
        let res = if !allow_overwrite && output.exists() {
            let _ = std::fs::remove_file(&part);
            Err(output_exists(&output))
        } else {
            // .part при ошибке остаётся: пользователь может забрать файл.
            std::fs::rename(&part, &output).map_err(|e| {
                AppError::new(
                    "output_rename_failed",
                    format!("{}: {e}; file kept at {}", output.display(), part.display()),
                )
            })
        };
        match res {
            Ok(()) => {
                log::info!("convert success: {}", output.display());
                let _ = app.emit(
                    "convert://done",
                    serde_json::json!({ "outputPath": output.to_string_lossy() }),
                );
            }
            Err(e) => {
                log::error!("convert failed: {}: {}", e.code, e.detail);
                emit_error(&app, e);
            }
        }
    } else {
        let _ = std::fs::remove_file(&part);
        let tail = Vec::from(stderr).join("\n");
        log::error!("convert failed: convert_failed: {tail}");
        emit_error(&app, AppError::new("convert_failed", tail));
    }
    drop(hold);
}

#[tauri::command]
pub fn cancel_convert(state: State<'_, ConvertState>) {
    state.abort();
}

#[tauri::command]
pub fn reveal_in_folder(path: String) -> Result<(), AppError> {
    tauri_plugin_opener::reveal_item_in_dir(PathBuf::from(path))
        .map_err(|e| AppError::new("reveal_failed", e.to_string()))
}

#[tauri::command]
pub fn open_log_dir(app: AppHandle) -> Result<(), AppError> {
    let reveal = |e: String| AppError::new("reveal_failed", e);
    let dir = app
        .path()
        .app_log_dir()
        .map_err(|e| reveal(e.to_string()))?;
    std::fs::create_dir_all(&dir).map_err(|e| reveal(format!("{}: {e}", dir.display())))?;
    tauri_plugin_opener::open_path(dir, None::<&str>).map_err(|e| reveal(e.to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn job(paths: &[&str], ms: u64) -> ConvertJob {
        ConvertJob {
            chapters: paths
                .iter()
                .map(|p| ChapterInput {
                    path: (*p).into(),
                    duration_ms: ms,
                    title: "t".into(),
                })
                .collect(),
            metadata: Metadata::default(),
            cover: Cover::None,
            output_path: "/o/a.m4b".into(),
            bitrate_kbps: 64,
            channels: 1,
            allow_overwrite: false,
        }
    }

    #[test]
    fn job_validation() {
        assert_eq!(validate_job(&job(&["/a.mp3", "/b.mp3"], 5)).unwrap(), 10);
        assert!(validate_job(&job(&[], 5)).is_err());
        assert!(validate_job(&job(&["a.mp3"], 5)).is_err());
        assert!(validate_job(&job(&["/a.mp3"], 0)).is_err());
        assert!(validate_job(&job(&["/a\n.mp3"], 5)).is_err());
        let mut j = job(&["/a.mp3"], 5);
        j.cover = Cover::Image {
            path: "x.png".into(),
        };
        assert!(validate_job(&j).is_err());
        for (b, c) in [(15, 1), (193, 1), (64, 0), (64, 3)] {
            let mut j = job(&["/a.mp3"], 5);
            (j.bitrate_kbps, j.channels) = (b, c);
            assert_eq!(validate_job(&j).unwrap_err().code, "invalid_job");
        }
    }

    #[test]
    fn job_deserializes_contract() {
        let j: ConvertJob = serde_json::from_str(
            r#"{"chapters":[{"path":"/a.mp3","durationMs":5,"title":"x"}],
            "metadata":{"title":"","author":"","narrator":"","year":"","genre":"","description":""},
            "cover":{"kind":"none"},"outputPath":"/o.m4b","bitrateKbps":48,"channels":2,"allowOverwrite":true}"#,
        )
        .unwrap();
        assert_eq!((j.bitrate_kbps, j.channels), (48, 2));
        assert!(j.allow_overwrite);
    }

    #[test]
    fn part_and_suggest() {
        assert_eq!(
            part_path(Path::new("/o/К.m4b")),
            PathBuf::from("/o/К.m4b.part")
        );
        let s = |out: Option<&str>, t: &str| {
            suggest_output_path(
                "/lib/Книга".into(),
                out.map(Into::into),
                t.into(),
                "А".into(),
                "Б".into(),
            )
        };
        let t = "{author} - {title}";
        assert_eq!(
            PathBuf::from(s(None, t).unwrap()),
            PathBuf::from("/lib/А - Б.m4b")
        );
        assert_eq!(
            PathBuf::from(s(Some("/out dir"), "{title}").unwrap()),
            PathBuf::from("/out dir/Б.m4b")
        );
        assert_eq!(s(Some("rel"), t).unwrap_err().code, "invalid_job");
    }

    #[test]
    fn check_reports_exists_and_alternative() {
        let d = tempfile::tempdir().unwrap();
        let p = d.path().join("a.m4b");
        let c = check(&p, 1000, 64).unwrap();
        assert!(!c.exists);
        std::fs::write(&p, b"x").unwrap();
        let c = check(&p, 1000, 64).unwrap();
        assert!(c.exists && c.alternative.ends_with("a (1).m4b"));
        let e = check(&p, u64::MAX / 1_000_000, 128).unwrap_err();
        assert_eq!(e.code, "not_enough_space");
    }

    #[test]
    fn release_reports_cancel_and_frees_slot() {
        let st = ConvertState::default();
        assert!(!st.release());
        *st.lock() = Some(Active {
            guard: None,
            part: PathBuf::from("/nonexistent/x.part"),
            tmp: None,
            cancelled: false,
        });
        assert!(!st.is_cancelled());
        st.abort();
        assert!(st.is_cancelled());
        assert!(st.release());
        assert!(st.lock().is_none());
    }

    #[test]
    fn cleanup_removes_only_job_dirs() {
        let d = tempfile::tempdir().unwrap();
        std::fs::create_dir_all(d.path().join("job-abc/x")).unwrap();
        std::fs::create_dir(d.path().join("other")).unwrap();
        std::fs::write(d.path().join("job-file"), b"x").unwrap();
        cleanup_stale_jobs(d.path());
        assert!(!d.path().join("job-abc").exists());
        assert!(d.path().join("other").exists());
        assert!(d.path().join("job-file").exists());
    }
}
