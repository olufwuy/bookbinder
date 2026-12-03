use crate::error::AppError;
use crate::ffmpeg::{ffmpeg_command, parse_version_line};
use tauri::AppHandle;

/// Запускает `ffmpeg -version` и возвращает первую строку вывода.
#[tauri::command]
pub async fn ffmpeg_version(app: AppHandle) -> Result<String, AppError> {
    let output = ffmpeg_command(&app)?
        .arg("-version")
        .output()
        .await
        .map_err(|e| AppError::new("ffmpeg_spawn_failed", e.to_string()))?;
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(AppError::new("ffmpeg_failed", stderr.trim()));
    }
    parse_version_line(&String::from_utf8_lossy(&output.stdout))
        .ok_or_else(|| AppError::new("ffmpeg_no_version", "empty ffmpeg -version output"))
}
