mod commands;
mod error;
mod ffmpeg;
mod sort;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            commands::ffmpeg::ffmpeg_version,
            commands::scan::scan_folder,
            commands::scan::scan_files,
            commands::probe::probe_files,
            commands::cover::pick_cover,
            commands::cover::load_cover
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
