use super::scan::ImageFile;
use crate::sort::natural_cmp;
use serde::Serialize;

#[derive(Debug, Serialize, PartialEq)]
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
    fn serializes_shape() {
        let v = serde_json::to_value(Cover::None).unwrap();
        assert_eq!(v, serde_json::json!({"kind":"none"}));
        let v = serde_json::to_value(image("x")).unwrap();
        assert_eq!(v, serde_json::json!({"kind":"image","path":"/b/x"}));
    }
}
