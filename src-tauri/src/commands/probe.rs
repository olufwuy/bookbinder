use crate::error::AppError;
use crate::ffmpeg::ffprobe_command;
use futures::StreamExt;
use serde::Serialize;
use serde_json::Value;
use std::collections::HashMap;
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::time::Duration;
use tauri::AppHandle;
use tauri_plugin_shell::process::CommandEvent;

const PROBE_TIMEOUT: Duration = Duration::from_secs(30);

#[derive(Debug, Serialize, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Tags {
    pub title: Option<String>,
    pub artist: Option<String>,
    pub album_artist: Option<String>,
    pub album: Option<String>,
    pub composer: Option<String>,
    pub genre: Option<String>,
    pub year: Option<String>,
    pub track: Option<u32>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProbeResult {
    pub path: String,
    pub duration_ms: Option<u64>,
    pub tags: Tags,
    pub has_embedded_cover: bool,
    pub error: Option<AppError>,
}

/// Разбор вывода ffprobe: (длительность мс если есть, теги, есть ли встроенная обложка).
pub fn parse_probe_json(s: &str) -> Result<(Option<u64>, Tags, bool), String> {
    let v: Value = serde_json::from_str(s).map_err(|e| e.to_string())?;
    let format = v.get("format").ok_or("no format section")?;
    let duration = format
        .get("duration")
        .and_then(|d| {
            d.as_str()
                .and_then(|s| s.parse::<f64>().ok())
                .or_else(|| d.as_f64())
        })
        .filter(|d| d.is_finite() && *d >= 0.0)
        .map(|d| (d * 1000.0).round() as u64);

    let raw: HashMap<String, String> = format
        .get("tags")
        .and_then(Value::as_object)
        .map(|m| {
            m.iter()
                .filter_map(|(k, v)| Some((k.to_lowercase(), v.as_str()?.trim().to_owned())))
                .filter(|(_, v)| !v.is_empty())
                .collect()
        })
        .unwrap_or_default();
    let get = |keys: &[&str]| keys.iter().find_map(|k| raw.get(*k).cloned());
    let tags = Tags {
        title: get(&["title"]),
        artist: get(&["artist"]),
        album_artist: get(&["album_artist", "album artist"]),
        album: get(&["album"]),
        composer: get(&["composer"]),
        genre: get(&["genre"]),
        year: get(&["date", "year"]).map(|y| match y.get(..4) {
            Some(h) if h.bytes().all(|b| b.is_ascii_digit()) => h.to_owned(),
            _ => y,
        }),
        track: get(&["track"]).and_then(|t| t.split('/').next()?.trim().parse().ok()),
    };

    let streams = v.get("streams").and_then(Value::as_array);
    let no_audio = streams.is_some_and(|ss| {
        !ss.iter()
            .any(|s| s.get("codec_type").and_then(Value::as_str) == Some("audio"))
    });
    if no_audio {
        return Err("no audio stream".into());
    }
    let has_cover = streams.is_some_and(|ss| {
        ss.iter().any(|s| {
            s.get("codec_type").and_then(Value::as_str) == Some("video")
                && s.pointer("/disposition/attached_pic")
                    .and_then(Value::as_i64)
                    == Some(1)
        })
    });
    Ok((duration, tags, has_cover))
}

async fn probe_one(app: AppHandle, path: String) -> ProbeResult {
    let mut r = ProbeResult {
        path: path.clone(),
        duration_ms: None,
        tags: Tags::default(),
        has_embedded_cover: false,
        error: None,
    };
    match run_probe(&app, &path).await {
        Ok((Some(ms), tags, cover)) if ms > 0 => {
            r.duration_ms = Some(ms);
            r.tags = tags;
            r.has_embedded_cover = cover;
        }
        Ok((_, tags, cover)) => {
            r.tags = tags;
            r.has_embedded_cover = cover;
            r.error = Some(AppError::new(
                "probe_no_duration",
                "no duration in ffprobe output",
            ));
        }
        Err(e) => r.error = Some(e),
    }
    r
}

/// Аргументы ffprobe; путь после `-i`, чтобы имя на `-` не стало опцией.
pub fn probe_args(path: &Path) -> Vec<OsString> {
    let mut a: Vec<OsString> = [
        "-v",
        "error",
        "-print_format",
        "json",
        "-show_format",
        "-show_streams",
        "-i",
    ]
    .map(OsString::from)
    .into();
    a.push(path.as_os_str().to_owned());
    a
}

fn probe_failed(detail: impl Into<String>) -> AppError {
    AppError::new("probe_failed", detail)
}

async fn run_probe(app: &AppHandle, path: &str) -> Result<(Option<u64>, Tags, bool), AppError> {
    let path = PathBuf::from(path);
    if !path.is_absolute() {
        return Err(probe_failed("path must be absolute"));
    }
    let (mut rx, child) = ffprobe_command(app)?
        .args(probe_args(&path))
        .spawn()
        .map_err(|e| probe_failed(e.to_string()))?;
    let collect = async {
        let (mut out, mut err, mut code) = (Vec::new(), Vec::new(), None);
        while let Some(ev) = rx.recv().await {
            match ev {
                CommandEvent::Stdout(b) => out.extend(b),
                CommandEvent::Stderr(b) => err.extend(b),
                CommandEvent::Terminated(p) => code = Some(p),
                CommandEvent::Error(e) => return Err(probe_failed(e)),
                _ => {}
            }
        }
        Ok((out, err, code))
    };
    let (out, err, code) = match tokio::time::timeout(PROBE_TIMEOUT, collect).await {
        Ok(r) => r?,
        Err(_) => {
            let _ = child.kill();
            return Err(probe_failed("timeout"));
        }
    };
    let ok = code.as_ref().is_some_and(|c| c.code == Some(0));
    if !ok {
        let stderr = String::from_utf8_lossy(&err).trim().to_owned();
        return Err(probe_failed(if stderr.is_empty() {
            match code {
                Some(c) => format!("ffprobe exited with code {:?}", c.code),
                None => "ffprobe terminated without status".to_owned(),
            }
        } else {
            stderr
        }));
    }
    parse_probe_json(&String::from_utf8_lossy(&out))
        .map_err(|e| probe_failed(format!("bad ffprobe json: {e}")))
}

#[tauri::command]
pub async fn probe_files(app: AppHandle, paths: Vec<String>) -> Result<Vec<ProbeResult>, AppError> {
    Ok(
        futures::stream::iter(paths.into_iter().map(|p| probe_one(app.clone(), p)))
            .buffered(4)
            .collect()
            .await,
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normal() {
        let j = r#"{"streams":[{"codec_type":"audio","disposition":{"attached_pic":0}}],
          "format":{"duration":"123.4567","tags":{"title":"Глава 1","artist":"A","album_artist":"AA","album":"B","composer":"C","genre":"G","date":"2020","track":"3"}}}"#;
        let (d, t, c) = parse_probe_json(j).unwrap();
        assert_eq!(d, Some(123457));
        assert!(!c);
        assert_eq!(t.title.as_deref(), Some("Глава 1"));
        assert_eq!(t.album_artist.as_deref(), Some("AA"));
        assert_eq!(t.year.as_deref(), Some("2020"));
        assert_eq!(t.track, Some(3));
    }

    #[test]
    fn uppercase_keys_and_track_total() {
        let j = r#"{"format":{"duration":"1","tags":{"TITLE":"T","ALBUM ARTIST":"X","YEAR":"1999","TRACK":"3/12"}}}"#;
        let (_, t, _) = parse_probe_json(j).unwrap();
        assert_eq!(t.title.as_deref(), Some("T"));
        assert_eq!(t.album_artist.as_deref(), Some("X"));
        assert_eq!(t.year.as_deref(), Some("1999"));
        assert_eq!(t.track, Some(3));
    }

    #[test]
    fn no_tags_and_no_duration() {
        let (d, t, c) = parse_probe_json(r#"{"format":{}}"#).unwrap();
        assert_eq!((d, t, c), (None, Tags::default(), false));
    }

    #[test]
    fn attached_pic() {
        let j = r#"{"streams":[{"codec_type":"audio"},{"codec_type":"video","disposition":{"attached_pic":1}}],"format":{"duration":"2.0"}}"#;
        assert!(parse_probe_json(j).unwrap().2);
    }

    #[test]
    fn no_audio_stream() {
        let j = r#"{"streams":[{"codec_type":"video"}],"format":{"duration":"2.0"}}"#;
        assert_eq!(parse_probe_json(j).unwrap_err(), "no audio stream");
    }

    #[test]
    fn year_first_four_digits() {
        let y = |v: &str| {
            let j = format!(r#"{{"format":{{"tags":{{"date":"{v}"}}}}}}"#);
            parse_probe_json(&j).unwrap().1.year
        };
        assert_eq!(y("2020-05-01T10:00").as_deref(), Some("2020"));
        assert_eq!(y(" 1999 ").as_deref(), Some("1999"));
        assert_eq!(y("spring").as_deref(), Some("spring"));
        assert_eq!(y("  "), None);
    }

    #[test]
    fn dash_path_goes_after_i() {
        let p = std::env::temp_dir().join("-version.mp3");
        let a = probe_args(&p);
        assert_eq!(a[a.len() - 2], "-i");
        assert_eq!(a[a.len() - 1], p.as_os_str());
    }

    #[test]
    fn garbage() {
        assert!(parse_probe_json("not json").is_err());
        assert!(parse_probe_json("{}").is_err());
    }
}
