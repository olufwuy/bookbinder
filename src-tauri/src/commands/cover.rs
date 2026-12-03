use super::scan::ImageFile;
use crate::error::AppError;
use crate::ffmpeg::{ffmpeg_command, run_with_timeout};
use crate::sort::natural_cmp;
use base64::Engine;
use serde::{Deserialize, Serialize};
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::time::Duration;
use tauri::AppHandle;

#[derive(Debug, Serialize, Deserialize, PartialEq)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum Cover {
    Image { path: String },
    Embedded { path: String },
    None,
}

const PRIORITY_NAMES: [&str; 4] = ["cover", "folder", "front", "обложка"];

fn by_rel(a: &ImageFile, b: &ImageFile) -> std::cmp::Ordering {
    natural_cmp(&a.rel_path, &b.rel_path)
}

pub fn pick(images: &[ImageFile], first_audio: Option<&str>, has_embedded: bool) -> Cover {
    let named = images
        .iter()
        .filter_map(|i| {
            let stem = std::path::Path::new(&i.name)
                .file_stem()?
                .to_string_lossy()
                .to_lowercase();
            PRIORITY_NAMES
                .iter()
                .position(|n| *n == stem)
                .map(|p| (p, i))
        })
        .min_by(|(pa, a), (pb, b)| pa.cmp(pb).then_with(|| by_rel(a, b)));
    let chosen = named.map(|(_, i)| i).or_else(|| {
        if images.len() == 1 {
            return images.first();
        }
        let area =
            |i: &ImageFile| u64::from(i.width.unwrap_or(0)) * u64::from(i.height.unwrap_or(0));
        images
            .iter()
            .min_by(|a, b| area(b).cmp(&area(a)).then_with(|| by_rel(a, b)))
    });
    match (chosen, first_audio) {
        (Some(i), _) => Cover::Image {
            path: i.path.clone(),
        },
        (None, Some(a)) if has_embedded => Cover::Embedded { path: a.to_owned() },
        _ => Cover::None,
    }
}

#[tauri::command]
pub fn pick_cover(
    images: Vec<ImageFile>,
    first_audio: Option<String>,
    first_audio_has_cover: bool,
) -> Cover {
    pick(&images, first_audio.as_deref(), first_audio_has_cover)
}

/// Аргументы ffmpeg для JPEG-превью в stdout; путь после `-i`.
pub fn cover_args(path: &Path) -> Vec<OsString> {
    let mut a: Vec<OsString> = ["-hide_banner", "-v", "error", "-i"]
        .map(OsString::from)
        .into();
    a.push(path.as_os_str().to_owned());
    a.extend(
        [
            "-map",
            "0:v:0",
            "-frames:v",
            "1",
            "-vf",
            "scale='min(600,iw)':'min(600,ih)':force_original_aspect_ratio=decrease",
            "-c:v",
            "mjpeg",
            "-q:v",
            "4",
            "-f",
            "mjpeg",
            "pipe:1",
        ]
        .map(OsString::from),
    );
    a
}

fn cover_failed(detail: impl Into<String>) -> AppError {
    AppError::new("cover_load_failed", detail)
}

#[tauri::command]
pub async fn load_cover(app: AppHandle, cover: Cover) -> Result<Option<String>, AppError> {
    let path = match cover {
        Cover::None => return Ok(None),
        Cover::Image { path } | Cover::Embedded { path } => PathBuf::from(path),
    };
    if !path.is_absolute() {
        return Err(cover_failed("path must be absolute"));
    }
    let cmd = ffmpeg_command(&app)?.args(cover_args(&path));
    let out = run_with_timeout(cmd, Duration::from_secs(30), "ffmpeg")
        .await
        .map_err(cover_failed)?;
    if out.is_empty() {
        return Err(cover_failed("ffmpeg produced no image"));
    }
    Ok(Some(format!(
        "data:image/jpeg;base64,{}",
        base64::engine::general_purpose::STANDARD.encode(out)
    )))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn img(name: &str, w: u32, h: u32) -> ImageFile {
        ImageFile {
            path: format!("/b/{name}"),
            rel_path: name.into(),
            name: name.into(),
            width: Some(w),
            height: Some(h),
        }
    }
    fn image(p: &str) -> Cover {
        Cover::Image {
            path: format!("/b/{p}"),
        }
    }

    #[test]
    fn named_wins_by_list_order() {
        let v = [
            img("big.jpg", 9000, 9000),
            img("Front.png", 1, 1),
            img("COVER.JPG", 1, 1),
        ];
        assert_eq!(pick(&v, None, true), image("COVER.JPG"));
        let v = [img("big.jpg", 9, 9), img("обложка.png", 1, 1)];
        assert_eq!(pick(&v, None, false), image("обложка.png"));
    }

    #[test]
    fn single_image() {
        assert_eq!(
            pick(&[img("x.jpg", 1, 1)], Some("/a.mp3"), true),
            image("x.jpg")
        );
    }

    #[test]
    fn largest_area_tie_by_natural() {
        let v = [
            img("a.jpg", 10, 10),
            img("b.jpg", 20, 20),
            img("c.jpg", 10, 40),
        ];
        assert_eq!(pick(&v, None, false), image("b.jpg"));
        let v = [img("p10.jpg", 5, 5), img("p2.jpg", 5, 5)];
        assert_eq!(pick(&v, None, false), image("p2.jpg"));
    }

    #[test]
    fn embedded_then_none() {
        assert_eq!(
            pick(&[], Some("/a.mp3"), true),
            Cover::Embedded {
                path: "/a.mp3".into()
            }
        );
        assert_eq!(pick(&[], Some("/a.mp3"), false), Cover::None);
        assert_eq!(pick(&[], None, true), Cover::None);
    }

    #[test]
    fn cover_args_path_after_i() {
        let p = std::env::temp_dir().join("-обложка & 🎧.jpg");
        let a = cover_args(&p);
        let i = a.iter().position(|x| x == "-i").unwrap();
        assert_eq!(a[i + 1], p.as_os_str());
        assert_eq!(a.last().unwrap(), "pipe:1");
    }

    #[test]
    fn deserializes_cover() {
        let c: Cover = serde_json::from_str(r#"{"kind":"embedded","path":"/a.mp3"}"#).unwrap();
        assert_eq!(
            c,
            Cover::Embedded {
                path: "/a.mp3".into()
            }
        );
        assert_eq!(
            serde_json::from_str::<Cover>(r#"{"kind":"none"}"#).unwrap(),
            Cover::None
        );
    }

    #[test]
    fn serializes_shape() {
        let v = serde_json::to_value(Cover::None).unwrap();
        assert_eq!(v, serde_json::json!({"kind":"none"}));
        let v = serde_json::to_value(image("x")).unwrap();
        assert_eq!(v, serde_json::json!({"kind":"image","path":"/b/x"}));
    }
}
