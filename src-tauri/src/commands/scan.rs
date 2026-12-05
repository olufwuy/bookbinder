use crate::error::AppError;
use crate::sort::natural_cmp;
use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Serialize, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AudioFile {
    pub path: String,
    pub rel_path: String,
    pub name: String,
    pub size: u64,
    pub modified_ms: u64,
}

#[derive(Debug, Serialize, serde::Deserialize, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ImageFile {
    pub path: String,
    pub rel_path: String,
    pub name: String,
    pub width: Option<u32>,
    pub height: Option<u32>,
}

#[derive(Debug, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ScanResult {
    pub audio: Vec<AudioFile>,
    pub images: Vec<ImageFile>,
    pub unsupported: Vec<String>,
    pub ignored_count: u32,
    pub has_subfolders: bool,
}

fn is_ignored(name: &str) -> bool {
    let l = name.to_lowercase();
    name.starts_with('.') || l == "thumbs.db" || l == "desktop.ini"
}

/// Относительный путь с '/' как разделителем (порядок не зависит от ОС).
fn sort_key(rel: &Path) -> String {
    rel.components()
        .map(|c| c.as_os_str().to_string_lossy().into_owned())
        .collect::<Vec<_>>()
        .join("/")
}

fn read_err(p: &Path, e: std::io::Error) -> AppError {
    AppError::new("folder_read_failed", format!("{}: {e}", p.display()))
}

/// Классификация файла (mp3 / картинка / прочее / игнор); общая для папки и перетащенных файлов.
fn classify_file(
    path: &Path,
    name: String,
    rel_s: String,
    meta: &fs::Metadata,
    res: &mut ScanResult,
) {
    if is_ignored(&name) {
        res.ignored_count += 1;
        return;
    }
    let ext = path
        .extension()
        .map(|e| e.to_string_lossy().to_lowercase())
        .unwrap_or_default();
    let Some(abs) = path.to_str().map(str::to_owned) else {
        res.unsupported.push(rel_s); // не UTF-8
        return;
    };
    match ext.as_str() {
        "mp3" => res.audio.push(AudioFile {
            path: abs,
            rel_path: rel_s,
            name,
            size: meta.len(),
            modified_ms: meta
                .modified()
                .ok()
                .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                .map(|d| d.as_millis() as u64)
                .unwrap_or(0),
        }),
        "jpg" | "jpeg" | "png" | "webp" => {
            let (width, height) = match imagesize::size(path) {
                Ok(s) => (Some(s.width as u32), Some(s.height as u32)),
                Err(_) => (None, None),
            };
            res.images.push(ImageFile {
                path: abs,
                rel_path: rel_s,
                name,
                width,
                height,
            })
        }
        _ => res.unsupported.push(rel_s),
    }
}

const MAX_DEPTH: u32 = 32;

fn walk(
    root: &Path,
    dir: &Path,
    depth: u32,
    recursive: bool,
    res: &mut ScanResult,
) -> Result<(), AppError> {
    let entries = match fs::read_dir(dir) {
        Ok(e) => e,
        // Нечитаемая вложенная папка не роняет скан.
        Err(_) if dir != root => {
            let rel = dir.strip_prefix(root).unwrap_or(dir);
            res.unsupported.push(sort_key(rel));
            return Ok(());
        }
        Err(e) => return Err(read_err(dir, e)),
    };
    for entry in entries {
        // Без записи нет и имени, поэтому пропускаем молча.
        let Ok(entry) = entry else { continue };
        let path = entry.path();
        let name = entry.file_name().to_string_lossy().into_owned();
        let rel = path.strip_prefix(root).unwrap_or(&path).to_path_buf();
        let rel_s = sort_key(&rel);
        // metadata() следует за симлинками; симлинк на папку не обходим.
        let is_symlink = entry.file_type().map(|t| t.is_symlink()).unwrap_or(false);
        let meta = match fs::metadata(&path) {
            Ok(m) => m,
            Err(_) if is_symlink => continue, // битая ссылка
            Err(_) => {
                res.unsupported.push(rel_s);
                continue;
            }
        };
        if meta.is_dir() {
            if name.starts_with('.') || is_symlink {
                continue;
            }
            res.has_subfolders = true;
            // Глубина ограничена: защита от циклов (junction на Windows).
            if recursive && depth < MAX_DEPTH {
                walk(root, &path, depth + 1, recursive, res)?;
            }
            continue;
        }
        classify_file(&path, name, rel_s, &meta, res);
    }
    Ok(())
}

fn sort_result(res: &mut ScanResult) {
    let key = |s: &str| sort_key(Path::new(s));
    res.audio
        .sort_by(|a, b| natural_cmp(&key(&a.rel_path), &key(&b.rel_path)));
    res.images
        .sort_by(|a, b| natural_cmp(&key(&a.rel_path), &key(&b.rel_path)));
    res.unsupported
        .sort_by(|a, b| natural_cmp(&key(a), &key(b)));
}

pub fn scan_dir(path: &Path, include_subfolders: bool) -> Result<ScanResult, AppError> {
    if !path.is_dir() {
        return Err(AppError::new(
            "folder_not_found",
            format!("{}: not a folder", path.display()),
        ));
    }
    let mut res = ScanResult::default();
    walk(path, path, 0, include_subfolders, &mut res)?;
    sort_result(&mut res);
    Ok(res)
}

/// Скан списка отдельных файлов (drag-and-drop); relPath = имя файла.
pub fn scan_paths(paths: &[PathBuf]) -> ScanResult {
    let mut res = ScanResult::default();
    let mut seen = std::collections::HashSet::new();
    for p in paths {
        if !seen.insert(p) {
            continue;
        }
        let name = p
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_else(|| p.to_string_lossy().into_owned());
        match fs::metadata(p) {
            Ok(m) if p.is_absolute() && m.is_file() => {
                classify_file(p, name.clone(), name, &m, &mut res)
            }
            _ => res.unsupported.push(name),
        }
    }
    sort_result(&mut res);
    res
}

#[tauri::command]
pub async fn scan_files(paths: Vec<String>) -> Result<ScanResult, AppError> {
    let paths: Vec<PathBuf> = paths.into_iter().map(PathBuf::from).collect();
    log::info!("scan_files start: {} paths", paths.len());
    let r = tauri::async_runtime::spawn_blocking(move || scan_paths(&paths))
        .await
        .map_err(|e| AppError::new("folder_read_failed", e.to_string()))?;
    log::info!("scan_files done: {} audio files", r.audio.len());
    Ok(r)
}

#[tauri::command]
pub async fn scan_folder(path: String, include_subfolders: bool) -> Result<ScanResult, AppError> {
    let p = PathBuf::from(path);
    log::info!("scan_folder start: {}", p.display());
    let r = tauri::async_runtime::spawn_blocking(move || scan_dir(&p, include_subfolders))
        .await
        .map_err(|e| AppError::new("folder_read_failed", e.to_string()))?;
    match &r {
        Ok(s) => log::info!("scan_folder done: {} audio files", s.audio.len()),
        Err(e) => log::error!("scan_folder failed: {}: {}", e.code, e.detail),
    }
    r
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn touch(root: &Path, rel: &str) {
        let p = root.join(rel);
        fs::create_dir_all(p.parent().unwrap()).unwrap();
        fs::write(p, b"").unwrap();
    }

    fn fixture() -> tempfile::TempDir {
        let d = tempfile::tempdir().unwrap();
        for f in [
            "01 Глава.mp3",
            "it's & 🎧 2.MP3",
            "10 track.mp3",
            "cover.JPG",
            "notes.txt",
            ".DS_Store",
            "._01.mp3",
            "Thumbs.db",
            "CD2/01.mp3",
            ".git/x.mp3",
        ] {
            touch(d.path(), f);
        }
        d
    }

    #[test]
    fn top_level_scan() {
        let d = fixture();
        let r = scan_dir(d.path(), false).unwrap();
        let names: Vec<_> = r.audio.iter().map(|a| a.name.as_str()).collect();
        assert_eq!(names, ["01 Глава.mp3", "10 track.mp3", "it's & 🎧 2.MP3"]);
        assert_eq!(r.images.len(), 1);
        assert_eq!(r.unsupported, ["notes.txt"]);
        assert_eq!(r.ignored_count, 3);
        assert!(r.has_subfolders);
        assert!(r.audio[0].path.starts_with(d.path().to_str().unwrap()));
    }

    #[test]
    fn scan_paths_files_and_rejects() {
        let d = fixture();
        let r = d.path();
        let v = vec![
            r.join("10 track.mp3"),
            r.join("01 Глава.mp3"),
            r.join("cover.JPG"),
            r.join(".DS_Store"),
            r.join("CD2"),
            r.join("missing.mp3"),
            r.join("notes.txt"),
            PathBuf::from("relative.mp3"),
        ];
        let res = scan_paths(&v);
        let names: Vec<_> = res.audio.iter().map(|a| a.rel_path.as_str()).collect();
        assert_eq!(names, ["01 Глава.mp3", "10 track.mp3"]);
        assert_eq!(res.images.len(), 1);
        assert_eq!(res.ignored_count, 1);
        assert!(!res.has_subfolders);
        assert_eq!(
            res.unsupported,
            ["CD2", "missing.mp3", "notes.txt", "relative.mp3"]
        );
    }

    #[test]
    fn scan_paths_dedups() {
        let d = fixture();
        let p = d.path().join("01 Глава.mp3");
        let res = scan_paths(&[
            p.clone(),
            p,
            d.path().join("notes.txt"),
            d.path().join("notes.txt"),
        ]);
        assert_eq!(res.audio.len(), 1);
        assert_eq!(res.unsupported, ["notes.txt"]);
    }

    #[test]
    fn recursive_scan() {
        let d = fixture();
        let r = scan_dir(d.path(), true).unwrap();
        assert_eq!(r.audio.len(), 4);
        assert_eq!(r.audio[2].rel_path, "CD2/01.mp3");
        assert!(r.audio.iter().all(|a| !a.rel_path.contains(".git")));
    }

    #[cfg(unix)]
    #[test]
    fn non_utf8_name_is_unsupported() {
        use std::ffi::OsStr;
        use std::os::unix::ffi::OsStrExt;
        let d = tempfile::tempdir().unwrap();
        let p = d.path().join(OsStr::from_bytes(b"bad\xff.mp3"));
        if fs::write(&p, b"").is_err() {
            return; // ФС не принимает такое имя
        }
        let r = scan_dir(d.path(), false).unwrap();
        assert!(r.audio.is_empty());
        assert_eq!(r.unsupported.len(), 1);
    }

    #[test]
    fn depth_is_limited() {
        let d = tempfile::tempdir().unwrap();
        let deep = "a/".repeat(40) + "x.mp3";
        touch(d.path(), &deep);
        touch(d.path(), "a/y.mp3");
        let r = scan_dir(d.path(), true).unwrap();
        assert_eq!(r.audio.len(), 1);
    }

    #[test]
    fn empty_folder_ok_and_missing_errors() {
        let d = tempfile::tempdir().unwrap();
        let r = scan_dir(d.path(), false).unwrap();
        assert!(r.audio.is_empty() && !r.has_subfolders);
        let e = scan_dir(&d.path().join("nope"), false).unwrap_err();
        assert_eq!(e.code, "folder_not_found");
    }

    #[test]
    fn png_dimensions() {
        // 1x1 PNG
        let png: &[u8] = &[
            0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0x0D, 0x49, 0x48, 0x44, 0x52,
            0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, 0x1F, 0x15, 0xC4, 0x89, 0, 0, 0, 0x0D, 0x49,
            0x44, 0x41, 0x54, 0x78, 0x9C, 0x63, 0xF8, 0xCF, 0xC0, 0xF0, 0x1F, 0, 0x05, 0, 0x01,
            0xFF, 0x89, 0x99, 0x3D, 0x1D, 0, 0, 0, 0, 0x49, 0x45, 0x4E, 0x44,
        ];
        let d = tempfile::tempdir().unwrap();
        fs::write(d.path().join("обложка.png"), png).unwrap();
        let r = scan_dir(d.path(), false).unwrap();
        assert_eq!((r.images[0].width, r.images[0].height), (Some(1), Some(1)));
    }
}
