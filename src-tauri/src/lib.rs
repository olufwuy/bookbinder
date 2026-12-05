mod commands;
mod error;
mod ffmpeg;
mod naming;
mod sort;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let level = if cfg!(debug_assertions) {
        log::LevelFilter::Debug
    } else {
        log::LevelFilter::Info
    };
    tauri::Builder::default()
        .plugin(
            tauri_plugin_log::Builder::new()
                .level(level)
                .targets([
                    tauri_plugin_log::Target::new(tauri_plugin_log::TargetKind::Stdout),
                    tauri_plugin_log::Target::new(tauri_plugin_log::TargetKind::LogDir {
                        file_name: None,
                    }),
                ])
                .build(),
        )
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_store::Builder::new().build())
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .manage(commands::convert::ConvertState::default())
        .setup(|app| {
            if let Ok(cache) = app.path().app_cache_dir() {
                commands::convert::cleanup_stale_jobs(&cache);
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::ffmpeg::ffmpeg_version,
            commands::scan::scan_folder,
            commands::scan::scan_files,
            commands::probe::probe_files,
            commands::cover::pick_cover,
            commands::cover::load_cover,
            commands::convert::suggest_output_path,
            commands::convert::check_output,
            commands::convert::convert,
            commands::convert::cancel_convert,
            commands::convert::reveal_in_folder,
            commands::convert::open_log_dir
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| {
            if let tauri::RunEvent::Exit = event {
                app.state::<commands::convert::ConvertState>().abort();
            }
        });
}
