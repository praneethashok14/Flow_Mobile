mod commands;
mod tabs;

use tabs::TabState;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Injected into every page the webview loads — provides the persistent
    // chrome bar (address bar + back + tabs) on external sites.
    let init_script = include_str!("../../src/init.js");

    tauri::Builder::default()
        .manage(TabState::default())
        .invoke_handler(tauri::generate_handler![
            commands::get_tabs,
            commands::new_tab,
            commands::close_tab,
            commands::switch_tab,
            commands::navigate,
            commands::go_back,
            commands::go_forward,
            commands::on_page_load,
            commands::on_title_change,
        ])
        .setup(move |app| {
            use tauri::{WebviewUrl, WebviewWindowBuilder};
            WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .initialization_script(init_script)
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running flow mobile");
}
