use crate::error::AppError;
use std::path::{Path, PathBuf};

const MAX_STEM_BYTES: usize = 196; // ~200 байт вместе с «.m4b»
const RESERVED: [&str; 28] = [
    "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8",
    "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9", "COM¹", "COM²",
    "COM³", "LPT¹", "LPT²", "LPT³",
];

/// Имя без расширения, безопасное для macOS и Windows.
pub fn sanitize_stem(s: &str) -> String {
    let replaced: String = s
        .chars()
        .map(|c| {
            if "<>:\"/\\|?*".contains(c) || c.is_control() {
                '_'
            } else {
                c
            }
        })
        .collect();
    let trim = |s: &str| {
        s.trim_matches(|c: char| c == '.' || c.is_whitespace())
            .to_owned()
    };
    let mut stem = trim(&replaced);
    if stem.len() > MAX_STEM_BYTES {
        let mut end = MAX_STEM_BYTES;
        while !stem.is_char_boundary(end) {
            end -= 1;
        }
        stem.truncate(end);
        stem = trim(&stem);
    }
    if stem.is_empty() {
        return "audiobook".into();
    }
    let first = stem.split('.').next().unwrap_or("").to_uppercase();
    if RESERVED.contains(&first.as_str()) {
        stem.insert(0, '_');
    }
    stem
}

/// Имя файла `.m4b` по шаблону с `{author}` и `{title}` (шаблон без расширения).
pub fn render_file_name(template: &str, author: &str, title: &str) -> String {
    let (author, title) = (author.trim(), title.trim());
    // Однопроходный разбор шаблона: (текст, это_значение_поля).
    let mut parts: Vec<(&str, bool)> = Vec::new();
    let mut rest = template;
    while let Some((i, name, val)) = [("{author}", author), ("{title}", title)]
        .iter()
        .filter_map(|&(m, v)| rest.find(m).map(|i| (i, m, v)))
        .min_by_key(|t| t.0)
    {
        if i > 0 {
            parts.push((&rest[..i], false));
        }
        parts.push((val, true));
        rest = &rest[i + name.len()..];
    }
    if !rest.is_empty() {
        parts.push((rest, false));
    }
    // Пустое поле убирает соседний литерал-разделитель: " - Книга" -> "Книга".
    let is_sep = |p: &(&str, bool)| {
        !p.1 && p
            .0
            .chars()
            .all(|c| c.is_whitespace() || "-–—_.,".contains(c))
    };
    let mut keep = vec![true; parts.len()];
    for i in 0..parts.len() {
        if parts[i].1 && parts[i].0.is_empty() {
            if i + 1 < parts.len() && keep[i + 1] && is_sep(&parts[i + 1]) {
                keep[i + 1] = false;
            } else if i > 0 && keep[i - 1] && is_sep(&parts[i - 1]) {
                keep[i - 1] = false;
            }
        }
    }
    let rendered: String = parts
        .iter()
        .zip(&keep)
        .filter(|(_, k)| **k)
        .map(|(p, _)| p.0)
        .collect();
    let stem = rendered.trim();
    let stem = if stem.is_empty() { title } else { stem };
    let n = stem.len();
    let stem =
        if n >= 4 && stem.is_char_boundary(n - 4) && stem[n - 4..].eq_ignore_ascii_case(".m4b") {
            &stem[..n - 4]
        } else {
            stem
        };
    format!("{}.m4b", sanitize_stem(stem))
}

/// Первый свободный `Имя (N).m4b` рядом с `path`.
pub fn alternative_path(path: &Path) -> Result<PathBuf, AppError> {
    let stem = path
        .file_stem()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_default();
    (1..=9999)
        .map(|n| path.with_file_name(format!("{stem} ({n}).m4b")))
        .find(|p| !p.exists())
        .ok_or_else(|| {
            AppError::new(
                "output_not_writable",
                format!("no free alternative name for {}", path.display()),
            )
        })
}

/// Путь абсолютный, `.m4b`, папка существует и доступна на запись.
pub fn validate_output_path(path: &Path) -> Result<(), AppError> {
    let bad = |d: String| AppError::new("output_not_writable", d);
    if !path.is_absolute() {
        return Err(bad("output path must be absolute".into()));
    }
    let is_m4b = path
        .extension()
        .is_some_and(|e| e.eq_ignore_ascii_case("m4b"));
    if !is_m4b {
        return Err(bad("output file must have .m4b extension".into()));
    }
    let dir = path
        .parent()
        .filter(|d| d.is_dir())
        .ok_or_else(|| bad("output folder does not exist".into()))?;
    tempfile::Builder::new()
        .prefix(".bookbinder-write-test")
        .tempfile_in(dir)
        .map(drop)
        .map_err(|e| bad(format!("{}: {e}", dir.display())))
}

#[cfg(test)]
mod tests {
    use super::*;

    const T: &str = "{author} - {title}";

    #[test]
    fn renders_and_keeps_unicode() {
        assert_eq!(
            render_file_name(T, "Автор", "it's & 🎧"),
            "Автор - it's & 🎧.m4b"
        );
    }

    #[test]
    fn empty_parts() {
        assert_eq!(render_file_name(T, "", "Книга"), "Книга.m4b");
        assert_eq!(render_file_name(T, "Автор", " "), "Автор.m4b");
        assert_eq!(render_file_name(T, "", ""), "audiobook.m4b");
        assert_eq!(render_file_name("{title}.M4B", "a", "b"), "b.m4b");
    }

    #[test]
    fn keeps_value_edges_and_literal_placeholders() {
        assert_eq!(render_file_name(T, "Mr.", "B"), "Mr. - B.m4b");
        assert_eq!(
            render_file_name("{title} ({author})", "A", "Mr. X."),
            "Mr. X. (A).m4b"
        );
        assert_eq!(render_file_name(T, "", "-Title-"), "-Title-.m4b");
        assert_eq!(render_file_name(T, "X {title}", "B"), "X {title} - B.m4b");
    }

    #[test]
    fn custom_templates() {
        assert_eq!(render_file_name("{title}", "A", "B"), "B.m4b");
        assert_eq!(
            render_file_name("{title} ({author})", "A", "B"),
            "B (A).m4b"
        );
        assert_eq!(render_file_name("{author}/{title}", "A", "B"), "A_B.m4b");
        assert_eq!(render_file_name("Моя книга", "A", "B"), "Моя книга.m4b");
        assert_eq!(render_file_name("{title}", "A", ""), "audiobook.m4b");
        assert_eq!(render_file_name("", "A", "B"), "B.m4b");
    }

    #[test]
    fn sanitizes() {
        assert_eq!(sanitize_stem("a<b>:c\"/\\|?*\td"), "a_b__c_______d");
        assert_eq!(sanitize_stem("name. . "), "name");
        assert_eq!(sanitize_stem("con"), "_con");
        assert_eq!(sanitize_stem("Lpt1.txt"), "_Lpt1.txt");
        assert_eq!(sanitize_stem("console"), "console");
        assert_eq!(sanitize_stem("com¹"), "_com¹");
        assert_eq!(sanitize_stem("..."), "audiobook");
    }

    #[test]
    fn truncates_on_char_boundary() {
        let s = sanitize_stem(&"Я".repeat(300));
        assert!(s.len() <= MAX_STEM_BYTES && s.chars().all(|c| c == 'Я'));
    }

    #[test]
    fn alternative_skips_existing() {
        let d = tempfile::tempdir().unwrap();
        let p = d.path().join("Книга.m4b");
        assert_eq!(
            alternative_path(&p).unwrap(),
            d.path().join("Книга (1).m4b")
        );
        std::fs::write(d.path().join("Книга (1).m4b"), b"").unwrap();
        std::fs::write(d.path().join("Книга (2).m4b"), b"").unwrap();
        assert_eq!(
            alternative_path(&p).unwrap(),
            d.path().join("Книга (3).m4b")
        );
    }

    #[test]
    fn validates_output() {
        let d = tempfile::tempdir().unwrap();
        assert!(validate_output_path(&d.path().join("a.m4b")).is_ok());
        assert!(validate_output_path(&d.path().join("a.mp3")).is_err());
        assert!(validate_output_path(&d.path().join("no/a.m4b")).is_err());
        assert!(validate_output_path(Path::new("a.m4b")).is_err());
    }
}
