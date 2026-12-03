use std::cmp::Ordering;

/// Куски строки: (это цифры?, текст). Цифры только ASCII 0-9.
fn chunks(s: &str) -> Vec<(bool, &str)> {
    let mut out = Vec::new();
    let mut start = 0;
    let mut cur: Option<bool> = None;
    for (i, c) in s.char_indices() {
        let d = c.is_ascii_digit();
        if cur != Some(d) {
            if let Some(k) = cur {
                out.push((k, &s[start..i]));
            }
            start = i;
            cur = Some(d);
        }
    }
    if let Some(k) = cur {
        out.push((k, &s[start..]));
    }
    out
}

fn cmp_digits(a: &str, b: &str) -> Ordering {
    let (ta, tb) = (a.trim_start_matches('0'), b.trim_start_matches('0'));
    ta.len()
        .cmp(&tb.len())
        .then_with(|| ta.cmp(tb))
        // при равном значении больше ведущих нулей идёт раньше
        .then_with(|| b.len().cmp(&a.len()))
}

/// Естественная сортировка (алгоритм общий с фронтом, см. naturalSort.cases.json).
pub fn natural_cmp(a: &str, b: &str) -> Ordering {
    let (ca, cb) = (chunks(a), chunks(b));
    for (x, y) in ca.iter().zip(cb.iter()) {
        let o = match (x.0, y.0) {
            (true, true) => cmp_digits(x.1, y.1),
            (true, false) => Ordering::Less,
            (false, true) => Ordering::Greater,
            (false, false) => x.1.to_lowercase().chars().cmp(y.1.to_lowercase().chars()),
        };
        if o != Ordering::Equal {
            return o;
        }
    }
    ca.len()
        .cmp(&cb.len())
        .then_with(|| a.chars().cmp(b.chars()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[derive(serde::Deserialize)]
    struct Case {
        input: Vec<String>,
        expected: Vec<String>,
    }

    #[test]
    fn shared_cases() {
        let cases: Vec<Case> =
            serde_json::from_str(include_str!("../../src/lib/naturalSort.cases.json")).unwrap();
        for c in cases {
            let mut v = c.input.clone();
            v.sort_by(|a, b| natural_cmp(a, b));
            assert_eq!(v, c.expected, "input: {:?}", c.input);
        }
    }

    #[test]
    fn huge_numbers_do_not_overflow() {
        let a = "99999999999999999999999999.mp3";
        let b = "100000000000000000000000000.mp3";
        assert_eq!(natural_cmp(a, b), Ordering::Less);
    }
}
