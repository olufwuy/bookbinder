/// Содержимое `files.txt` для concat demuxer: `file '<путь>'`, `'` -> `'\''`.
/// Внутри одинарных кавычек обратный слэш (Windows-пути) остаётся как есть.
pub fn files_txt<S: AsRef<str>>(paths: &[S]) -> String {
    let mut out = String::new();
    for p in paths {
        out.push_str("file '");
        out.push_str(&p.as_ref().replace('\'', "'\\''"));
        out.push_str("'\n");
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn plain_and_special_names() {
        let s = files_txt(&["/b/01 Глава.mp3", "/b/it's & 🎧.mp3", "C:\\Книги\\a b.mp3"]);
        assert_eq!(
            s,
            "file '/b/01 Глава.mp3'\nfile '/b/it'\\''s & 🎧.mp3'\nfile 'C:\\Книги\\a b.mp3'\n"
        );
    }

    #[test]
    fn empty_list() {
        assert_eq!(files_txt::<&str>(&[]), "");
    }
}
