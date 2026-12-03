use crate::error::AppError;
use tauri::{AppHandle, Runtime};
use tauri_plugin_shell::{ShellExt, process::Command};

/// Sidecar-команда ffmpeg (имя совпадает с `externalBin`).
pub fn ffmpeg_command<R: Runtime>(app: &AppHandle<R>) -> Result<Command, AppError> {
    app.shell()
        .sidecar("ffmpeg")
        .map_err(|e| AppError::new("ffmpeg_not_found", e.to_string()))
}

/// Sidecar-команда ffprobe (имя совпадает с `externalBin`).
#[allow(dead_code)] // будет использоваться командой probe_files
pub fn ffprobe_command<R: Runtime>(app: &AppHandle<R>) -> Result<Command, AppError> {
    app.shell()
        .sidecar("ffprobe")
        .map_err(|e| AppError::new("ffmpeg_not_found", format!("ffprobe: {e}")))
}

/// Первая непустая строка вывода `ffmpeg -version` (без CR/LF).
pub fn parse_version_line(stdout: &str) -> Option<String> {
    stdout
        .lines()
        .map(str::trim)
        .find(|l| !l.is_empty())
        .map(str::to_owned)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn empty_output() {
        assert_eq!(parse_version_line(""), None);
        assert_eq!(parse_version_line("\n\r\n"), None);
    }

    #[test]
    fn normal_output() {
        let s = "ffmpeg version 7.1 Copyright (c) 2000-2024\nbuilt with clang\n";
        assert_eq!(
            parse_version_line(s).as_deref(),
            Some("ffmpeg version 7.1 Copyright (c) 2000-2024")
        );
    }

    #[test]
    fn crlf_output() {
        let s = "ffmpeg version 7.1\r\nbuilt with gcc\r\n";
        assert_eq!(parse_version_line(s).as_deref(), Some("ffmpeg version 7.1"));
    }
}
