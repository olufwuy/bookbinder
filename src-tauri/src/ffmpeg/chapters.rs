use serde::Deserialize;
use std::fmt::Write;

#[derive(Debug, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ChapterInput {
    pub path: String,
    pub duration_ms: u64,
    pub title: String,
}

#[derive(Debug, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct Metadata {
    pub title: String,
    pub author: String,
    pub narrator: String,
    pub year: String,
    pub genre: String,
    pub description: String,
}

/// Экранирование значения FFMETADATA: `=`, `;`, `#`, `\` и перевод строки получают `\`.
pub fn escape_value(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for c in s.chars() {
        match c {
            '\r' => {}
            '=' | ';' | '#' | '\\' | '\n' => {
                out.push('\\');
                out.push(c);
            }
            _ => out.push(c),
        }
    }
    out
}

/// Содержимое `chapters.txt` (FFMETADATA1): теги книги и главы (TIMEBASE 1/1000, границы кумулятивно).
pub fn ffmetadata(meta: &Metadata, chapters: &[ChapterInput]) -> String {
    let mut s = String::from(";FFMETADATA1\n");
    let tags = [
        ("title", &meta.title),
        ("album", &meta.title),
        ("artist", &meta.author),
        ("album_artist", &meta.author),
        ("composer", &meta.narrator),
        ("date", &meta.year),
        ("genre", &meta.genre),
        ("description", &meta.description),
        ("comment", &meta.description),
    ];
    for (k, v) in tags {
        let v = v.trim();
        if !v.is_empty() {
            let _ = writeln!(s, "{k}={}", escape_value(v));
        }
    }
    let mut start = 0u64;
    for c in chapters {
        let end = start + c.duration_ms;
        let _ = write!(
            s,
            "[CHAPTER]\nTIMEBASE=1/1000\nSTART={start}\nEND={end}\ntitle={}\n",
            escape_value(c.title.trim())
        );
        start = end;
    }
    s
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ch(title: &str, ms: u64) -> ChapterInput {
        ChapterInput {
            path: "/x.mp3".into(),
            duration_ms: ms,
            title: title.into(),
        }
    }

    #[test]
    fn chapter_boundaries_are_cumulative() {
        let s = ffmetadata(&Metadata::default(), &[ch("Глава 1", 1000), ch("B", 2500)]);
        assert!(s.starts_with(";FFMETADATA1\n[CHAPTER]\n"));
        assert!(s.contains("START=0\nEND=1000\ntitle=Глава 1\n"));
        assert!(s.contains("START=1000\nEND=3500\ntitle=B\n"));
    }

    #[test]
    fn empty_tags_skipped_and_mapped() {
        let m = Metadata {
            title: "T".into(),
            author: "A".into(),
            narrator: "N".into(),
            description: "D".into(),
            ..Metadata::default()
        };
        let s = ffmetadata(&m, &[]);
        for l in [
            "title=T",
            "album=T",
            "artist=A",
            "album_artist=A",
            "composer=N",
            "description=D",
            "comment=D",
        ] {
            assert!(s.contains(&format!("{l}\n")), "{l}");
        }
        assert!(!s.contains("date=") && !s.contains("genre="));
    }

    #[test]
    fn escaping() {
        assert_eq!(escape_value("a=b;c#d\\e\nf\r"), "a\\=b\\;c\\#d\\\\e\\\nf");
        assert_eq!(escape_value("Глава 🎧 it's"), "Глава 🎧 it's");
        let s = ffmetadata(&Metadata::default(), &[ch("1=2", 5)]);
        assert!(s.contains("title=1\\=2\n"));
    }
}
