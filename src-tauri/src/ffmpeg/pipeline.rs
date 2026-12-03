use serde::{Deserialize, Serialize};
use std::ffi::OsString;
use std::path::Path;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Preset {
    Compact,
    Standard,
    High,
}

impl Preset {
    pub fn bitrate_kbps(self) -> u64 {
        match self {
            Preset::Compact => 48,
            Preset::Standard => 64,
            Preset::High => 128,
        }
    }

    pub fn channels(self) -> u8 {
        if self == Preset::High { 2 } else { 1 }
    }
}

/// Оценка размера результата с запасом 10% (Design Doc 11), в байтах.
pub fn required_bytes(preset: Preset, total_ms: u64) -> u64 {
    (preset.bitrate_kbps() * 125 * total_ms / 1000) * 11 / 10
}

/// Аргументы подготовки `cover.jpg` (до 1400 px, один кадр).
pub fn cover_prepare_args(src: &Path, dst: &Path) -> Vec<OsString> {
    let mut a: Vec<OsString> = ["-hide_banner", "-y", "-i"].map(OsString::from).into();
    a.push(src.as_os_str().to_owned());
    a.extend(
        [
            "-map",
            "0:v:0",
            "-frames:v",
            "1",
            "-vf",
            "scale='min(1400,iw)':'min(1400,ih)':force_original_aspect_ratio=decrease",
            "-c:v",
            "mjpeg",
            "-q:v",
            "3",
            "-update",
            "1",
            "-f",
            "image2",
        ]
        .map(OsString::from),
    );
    a.push(dst.as_os_str().to_owned());
    a
}

pub struct EncodeArgs<'a> {
    pub files_txt: &'a Path,
    pub chapters_txt: &'a Path,
    pub cover: Option<&'a Path>,
    pub codec: &'a str,
    pub preset: Preset,
    pub output: &'a Path,
}

/// Аргументы основной команды ffmpeg (Design Doc 6.2).
pub fn build_args(a: &EncodeArgs) -> Vec<OsString> {
    let mut v: Vec<OsString> = ["-hide_banner", "-y", "-f", "concat", "-safe", "0", "-i"]
        .map(OsString::from)
        .into();
    v.push(a.files_txt.as_os_str().to_owned());
    v.push("-i".into());
    v.push(a.chapters_txt.as_os_str().to_owned());
    if let Some(c) = a.cover {
        v.push("-i".into());
        v.push(c.as_os_str().to_owned());
    }
    v.extend(["-map", "0:a"].map(OsString::from));
    if a.cover.is_some() {
        v.extend(["-map", "2:v"].map(OsString::from));
    }
    v.extend(["-map_metadata", "1", "-map_chapters", "1", "-c:a"].map(OsString::from));
    v.push(a.codec.into());
    v.extend(["-b:a".to_owned(), format!("{}k", a.preset.bitrate_kbps())].map(OsString::from));
    v.extend(["-ac".to_owned(), a.preset.channels().to_string()].map(OsString::from));
    if a.cover.is_some() {
        v.extend(["-c:v", "mjpeg", "-disposition:v", "attached_pic"].map(OsString::from));
    }
    v.extend(
        [
            "-movflags",
            "+faststart",
            "-progress",
            "pipe:1",
            "-nostats",
            "-f",
            "mp4",
        ]
        .map(OsString::from),
    );
    v.push(a.output.as_os_str().to_owned());
    v
}

/// Есть ли кодек `aac_at` в выводе `ffmpeg -hide_banner -encoders`.
pub fn encoders_have_aac_at(stdout: &str) -> bool {
    stdout
        .lines()
        .any(|l| l.split_whitespace().nth(1) == Some("aac_at"))
}

#[derive(Debug, PartialEq)]
pub enum ProgressLine {
    OutTimeUs(u64),
    End,
}

/// Разбор строки `-progress`: `out_time_us=`/`out_time_ms=` (оба в микросекундах) и `progress=end`.
pub fn parse_progress_line(line: &str) -> Option<ProgressLine> {
    let (k, v) = line.trim().split_once('=')?;
    match k {
        "out_time_us" | "out_time_ms" => v.trim().parse::<u64>().ok().map(ProgressLine::OutTimeUs),
        "progress" if v.trim() == "end" => Some(ProgressLine::End),
        _ => None,
    }
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ProgressPayload {
    pub percent: f64,
    pub elapsed_ms: u64,
    pub eta_ms: Option<u64>,
}

pub fn progress_payload(out_time_us: u64, total_ms: u64, elapsed_ms: u64) -> ProgressPayload {
    let percent =
        (out_time_us as f64 / (total_ms.max(1) as f64 * 1000.0) * 100.0).clamp(0.0, 100.0);
    let eta_ms =
        (percent >= 1.0).then(|| (elapsed_ms as f64 * (100.0 - percent) / percent).round() as u64);
    ProgressPayload {
        percent,
        elapsed_ms,
        eta_ms,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ffmpeg::{chapters, concat};
    use std::path::PathBuf;
    use std::process::Command;

    fn strs(v: &[OsString]) -> Vec<String> {
        v.iter().map(|s| s.to_string_lossy().into_owned()).collect()
    }

    fn args(cover: Option<&Path>, preset: Preset) -> Vec<String> {
        strs(&build_args(&EncodeArgs {
            files_txt: Path::new("/t/files.txt"),
            chapters_txt: Path::new("/t/chapters.txt"),
            cover,
            codec: "aac",
            preset,
            output: Path::new("/o/Книга.m4b.part"),
        }))
    }

    fn has_seq(v: &[String], seq: &[&str]) -> bool {
        v.windows(seq.len()).any(|w| w == seq)
    }

    #[test]
    fn args_without_cover() {
        let a = args(None, Preset::Standard);
        assert!(has_seq(
            &a,
            &["-f", "concat", "-safe", "0", "-i", "/t/files.txt"]
        ));
        assert!(has_seq(&a, &["-c:a", "aac", "-b:a", "64k", "-ac", "1"]));
        assert!(has_seq(&a, &["-map", "0:a", "-map_metadata", "1"]));
        assert!(
            !a.iter()
                .any(|s| s == "-c:v" || s == "2:v" || s == "/t/cover.jpg")
        );
        assert_eq!(a.last().unwrap(), "/o/Книга.m4b.part");
        assert!(has_seq(
            &a,
            &["-progress", "pipe:1", "-nostats", "-f", "mp4"]
        ));
    }

    #[test]
    fn args_with_cover_and_presets() {
        let a = args(Some(Path::new("/t/cover.jpg")), Preset::High);
        assert!(has_seq(
            &a,
            &["-i", "/t/chapters.txt", "-i", "/t/cover.jpg"]
        ));
        assert!(has_seq(&a, &["-map", "0:a", "-map", "2:v"]));
        assert!(has_seq(&a, &["-b:a", "128k", "-ac", "2"]));
        assert!(has_seq(
            &a,
            &["-c:v", "mjpeg", "-disposition:v", "attached_pic"]
        ));
        assert!(has_seq(
            &args(None, Preset::Compact),
            &["-b:a", "48k", "-ac", "1"]
        ));
    }

    #[test]
    fn preset_serde_and_size() {
        assert_eq!(
            serde_json::from_str::<Preset>("\"high\"").unwrap(),
            Preset::High
        );
        // 1 час, 64 кбит/с = 28.8 МБ, +10%
        assert_eq!(
            required_bytes(Preset::Standard, 3_600_000),
            28_800_000 * 11 / 10
        );
    }

    #[test]
    fn aac_at_detection() {
        let s = " A....D aac                  AAC (Advanced Audio Coding)\n A....D aac_at               aac (AudioToolbox)\n";
        assert!(encoders_have_aac_at(s));
        assert!(!encoders_have_aac_at(
            " A....D aac    AAC\n A....D libfdk_aac_at x\n"
        ));
    }

    #[test]
    fn progress_parsing() {
        use ProgressLine::*;
        assert_eq!(
            parse_progress_line("out_time_us=1500000\n"),
            Some(OutTimeUs(1_500_000))
        );
        assert_eq!(parse_progress_line("out_time_ms=42"), Some(OutTimeUs(42)));
        assert_eq!(parse_progress_line("out_time_us=N/A"), None);
        assert_eq!(parse_progress_line("out_time_us=-9"), None);
        assert_eq!(parse_progress_line("progress=end"), Some(End));
        assert_eq!(parse_progress_line("progress=continue"), None);
        assert_eq!(parse_progress_line("bitrate=1kbits/s"), None);
    }

    #[test]
    fn payload_percent_and_eta() {
        let p = progress_payload(5_000_000, 10_000, 2000);
        assert_eq!((p.percent, p.eta_ms), (50.0, Some(2000)));
        assert_eq!(progress_payload(99_000_000, 10_000, 1).percent, 100.0);
        assert_eq!(progress_payload(0, 10_000, 5).eta_ms, None);
    }

    // ---- интеграционный тест: реальный ffmpeg/ffprobe из src-tauri/binaries ----

    fn sidecar(name: &str) -> Option<PathBuf> {
        let dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("binaries");
        std::fs::read_dir(dir)
            .ok()?
            .filter_map(Result::ok)
            .map(|e| e.path())
            .find(|p| {
                p.file_name()
                    .and_then(|n| n.to_str())
                    .is_some_and(|n| n.starts_with(&format!("{name}-")))
            })
    }

    /// MPEG-1 Layer III, 44100 Гц, 128 кбит/с, mono, 192 кадра по 417 байт (тишина), ~5 с.
    fn silent_mp3() -> Vec<u8> {
        let mut frame = vec![0u8; 417];
        frame[..4].copy_from_slice(&[0xFF, 0xFB, 0x90, 0xC4]);
        frame.repeat(192)
    }

    fn probe(ffprobe: &Path, file: &Path) -> serde_json::Value {
        let out = Command::new(ffprobe)
            .args([
                "-v",
                "error",
                "-show_chapters",
                "-show_format",
                "-show_streams",
                "-print_format",
                "json",
            ])
            .arg(file)
            .output()
            .unwrap();
        assert!(
            out.status.success(),
            "{}",
            String::from_utf8_lossy(&out.stderr)
        );
        serde_json::from_slice(&out.stdout).unwrap()
    }

    #[test]
    fn converts_three_mp3_to_m4b_with_chapters_and_cover() {
        use base64::Engine;
        let (Some(ffmpeg), Some(ffprobe)) = (sidecar("ffmpeg"), sidecar("ffprobe")) else {
            eprintln!("SKIPPED: ffmpeg/ffprobe not found in src-tauri/binaries");
            return;
        };
        let dir = tempfile::tempdir().unwrap();
        let names = ["01 Глава.mp3", "02 it's & 🎧.mp3", "03 x.mp3"];
        let mut input = Vec::new();
        for n in names {
            let p = dir.path().join(n);
            std::fs::write(&p, silent_mp3()).unwrap();
            input.push(p);
        }
        let src_ms = (probe(&ffprobe, &input[0])["format"]["duration"]
            .as_str()
            .unwrap()
            .parse::<f64>()
            .unwrap()
            * 1000.0) as u64;
        assert!((4900..=5100).contains(&src_ms), "source mp3 is {src_ms} ms");

        let png = base64::engine::general_purpose::STANDARD
            .decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==")
            .unwrap();
        let png_path = dir.path().join("обложка & x.png");
        std::fs::write(&png_path, png).unwrap();

        let paths: Vec<String> = input
            .iter()
            .map(|p| p.to_string_lossy().into_owned())
            .collect();
        let files_txt = dir.path().join("files.txt");
        std::fs::write(&files_txt, concat::files_txt(&paths)).unwrap();
        let chs: Vec<chapters::ChapterInput> = paths
            .iter()
            .zip(["Глава один", "Two = it's; #3", "Три"])
            .map(|(p, t)| chapters::ChapterInput {
                path: p.clone(),
                duration_ms: src_ms,
                title: t.into(),
            })
            .collect();
        let meta = chapters::Metadata {
            title: "Книга: тест".into(),
            author: "Автор".into(),
            ..Default::default()
        };
        let chapters_txt = dir.path().join("chapters.txt");
        std::fs::write(&chapters_txt, chapters::ffmetadata(&meta, &chs)).unwrap();

        let cover = dir.path().join("cover.jpg");
        let out = Command::new(&ffmpeg)
            .args(cover_prepare_args(&png_path, &cover))
            .output()
            .unwrap();
        assert!(
            out.status.success(),
            "{}",
            String::from_utf8_lossy(&out.stderr)
        );

        let enc = Command::new(&ffmpeg)
            .args(["-hide_banner", "-encoders"])
            .output()
            .unwrap();
        let codec = if cfg!(target_os = "macos")
            && encoders_have_aac_at(&String::from_utf8_lossy(&enc.stdout))
        {
            "aac_at"
        } else {
            "aac"
        };
        let output = dir.path().join("Книга.m4b.part");
        let out = Command::new(&ffmpeg)
            .args(build_args(&EncodeArgs {
                files_txt: &files_txt,
                chapters_txt: &chapters_txt,
                cover: Some(&cover),
                codec,
                preset: Preset::Standard,
                output: &output,
            }))
            .output()
            .unwrap();
        assert!(
            out.status.success(),
            "{}",
            String::from_utf8_lossy(&out.stderr)
        );
        let progress = String::from_utf8_lossy(&out.stdout);
        assert!(
            progress
                .lines()
                .any(|l| parse_progress_line(l) == Some(ProgressLine::End))
        );

        let j = probe(&ffprobe, &output);
        let dur: f64 = j["format"]["duration"].as_str().unwrap().parse().unwrap();
        assert!(
            (dur - 3.0 * src_ms as f64 / 1000.0).abs() <= 0.5,
            "duration {dur}"
        );
        let titles: Vec<&str> = j["chapters"]
            .as_array()
            .unwrap()
            .iter()
            .map(|c| c["tags"]["title"].as_str().unwrap())
            .collect();
        assert_eq!(titles, ["Глава один", "Two = it's; #3", "Три"]);
        let streams = j["streams"].as_array().unwrap();
        assert!(
            streams
                .iter()
                .any(|s| s["codec_type"] == "video" && s["disposition"]["attached_pic"] == 1)
        );
        let tags = &j["format"]["tags"];
        assert_eq!(tags["title"], "Книга: тест");
        assert_eq!(tags["artist"], "Автор");
    }
}
