pub mod chapters;
pub mod concat;
pub mod pipeline;

use crate::error::AppError;
use std::time::Duration;
use tauri::{AppHandle, Runtime};
use tauri_plugin_shell::{
    ShellExt,
    process::{Command, CommandChild, CommandEvent},
};

/// Sidecar-команда ffmpeg (имя совпадает с `externalBin`).
pub fn ffmpeg_command<R: Runtime>(app: &AppHandle<R>) -> Result<Command, AppError> {
    app.shell()
        .sidecar("ffmpeg")
        .map_err(|e| AppError::new("ffmpeg_not_found", e.to_string()))
}

/// Sidecar-команда ffprobe (имя совпадает с `externalBin`).
pub fn ffprobe_command<R: Runtime>(app: &AppHandle<R>) -> Result<Command, AppError> {
    app.shell()
        .sidecar("ffprobe")
        .map_err(|e| AppError::new("ffmpeg_not_found", format!("ffprobe: {e}")))
}

/// Держит дочерний процесс и убивает его при drop (таймаут, ошибка, отмена future),
/// если не вызван `disarm` после штатного завершения.
pub struct ChildGuard(Option<CommandChild>);

impl ChildGuard {
    pub fn new(child: CommandChild) -> Self {
        Self(Some(child))
    }

    /// Процесс завершился сам: kill при drop больше не нужен.
    pub fn disarm(&mut self) {
        self.0 = None;
    }
}

impl Drop for ChildGuard {
    fn drop(&mut self) {
        if let Some(child) = self.0.take() {
            let _ = child.kill();
        }
    }
}

/// Запуск sidecar с таймаутом (kill по истечении). Ok(stdout) при коде 0, иначе текст ошибки.
pub async fn run_with_timeout(
    cmd: Command,
    timeout: Duration,
    tool: &str,
) -> Result<Vec<u8>, String> {
    let (mut rx, child) = cmd.spawn().map_err(|e| e.to_string())?;
    let mut guard = ChildGuard::new(child);
    let collect = async {
        let (mut out, mut err, mut code) = (Vec::new(), Vec::new(), None);
        while let Some(ev) = rx.recv().await {
            match ev {
                CommandEvent::Stdout(b) => out.extend(b),
                CommandEvent::Stderr(b) => err.extend(b),
                CommandEvent::Terminated(p) => {
                    code = Some(p);
                    break;
                }
                CommandEvent::Error(e) => return Err(e),
                _ => {}
            }
        }
        Ok((out, err, code))
    };
    let (out, err, code) = match tokio::time::timeout(timeout, collect).await {
        Ok(r) => r?,
        Err(_) => return Err("timeout".into()),
    };
    if code.is_some() {
        guard.disarm();
    }
    if code.as_ref().is_some_and(|c| c.code == Some(0)) {
        return Ok(out);
    }
    let stderr = String::from_utf8_lossy(&err).trim().to_owned();
    Err(if !stderr.is_empty() {
        stderr
    } else {
        match code {
            Some(c) => format!("{tool} exited with code {:?}", c.code),
            None => format!("{tool} terminated without status"),
        }
    })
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
