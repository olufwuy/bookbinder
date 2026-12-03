/// Ошибка команд: фронтенд по `code` подбирает локализованный текст, `detail` технический (англ.).
#[derive(Debug, serde::Serialize)]
pub struct AppError {
    pub code: &'static str,
    pub detail: String,
}

impl AppError {
    pub fn new(code: &'static str, detail: impl Into<String>) -> Self {
        Self {
            code,
            detail: detail.into(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn serializes_code_and_detail() {
        let v = serde_json::to_value(AppError::new("ffmpeg_failed", "boom")).unwrap();
        assert_eq!(
            v,
            serde_json::json!({ "code": "ffmpeg_failed", "detail": "boom" })
        );
    }
}
