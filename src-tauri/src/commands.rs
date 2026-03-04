use crate::tabs::{TabInfo, TabState};
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State};

#[derive(Clone, Debug, Serialize)]
struct TabTitleChangedPayload {
    tab_id: u32,
    title: String,
}

#[derive(Clone, Debug, Serialize)]
struct NavigationCommittedPayload {
    tab_id: u32,
    url: String,
}

// Home page URL differs by platform at compile time.
fn home_url() -> &'static str {
    if cfg!(target_os = "android") || cfg!(target_os = "ios") {
        // Wry on Android/iOS uses http:// (not https://) for the custom-protocol
        // workaround by default (WebViewBuilderExtAndroid::with_https_scheme is false).
        // Using https:// here causes the request handler to not recognise the URL
        // as a tauri:// protocol URL, resulting in "webpage not available".
        "http://tauri.localhost/index.html"
    } else {
        "tauri://localhost/index.html"
    }
}

// Navigate the main WebviewWindow to a URL.
fn nav(app: &AppHandle, url: &str) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("main") {
        let parsed: tauri::Url = url.parse().map_err(|e| format!("Invalid URL: {e}"))?;
        win.navigate(parsed).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub fn get_tabs(state: State<TabState>) -> Vec<TabInfo> {
    state.lock().unwrap().all_infos()
}

#[tauri::command]
pub fn new_tab(
    app: AppHandle,
    state: State<'_, TabState>,
    url: Option<String>,
) -> Result<Vec<TabInfo>, String> {
    let url = url.unwrap_or_default();
    let tabs = {
        let mut manager = state.lock().unwrap();
        manager.add_tab(&url);
        manager.all_infos()
    };

    let target = if url.is_empty() { home_url().to_string() } else { url };
    nav(&app, &target)?;

    app.emit("tabs-updated", tabs.clone()).ok();
    Ok(tabs)
}

#[tauri::command]
pub fn close_tab(
    app: AppHandle,
    state: State<'_, TabState>,
    tab_id: u32,
) -> Result<Vec<TabInfo>, String> {
    {
        let manager = state.lock().unwrap();
        if manager.get_tab(tab_id).is_none() {
            return Err(format!("Tab {tab_id} not found"));
        }
    }

    {
        let mut manager = state.lock().unwrap();
        manager.remove_tab(tab_id);
    }

    let (active_url, tabs) = {
        let manager = state.lock().unwrap();
        (manager.active_tab_url(), manager.all_infos())
    };

    let target = active_url.unwrap_or_else(|| home_url().to_string());
    nav(&app, &target)?;

    app.emit("tabs-updated", tabs.clone()).ok();
    Ok(tabs)
}

#[tauri::command]
pub fn switch_tab(
    app: AppHandle,
    state: State<'_, TabState>,
    tab_id: u32,
) -> Result<Vec<TabInfo>, String> {
    let url = {
        let mut manager = state.lock().unwrap();
        if manager.get_tab(tab_id).is_none() {
            return Err(format!("Tab {tab_id} not found"));
        }
        manager.set_active(tab_id);
        manager.get_tab(tab_id).unwrap().url.clone()
    };

    nav(&app, &url)?;

    let tabs = state.lock().unwrap().all_infos();
    app.emit("tabs-updated", tabs.clone()).ok();
    Ok(tabs)
}

#[tauri::command]
pub fn navigate(
    app: AppHandle,
    state: State<'_, TabState>,
    url: String,
) -> Result<(), String> {
    {
        let mut manager = state.lock().unwrap();
        if let Some(id) = manager.active_id {
            if let Some(tab) = manager.get_tab_mut(id) {
                tab.url = url.clone();
            }
        }
    }
    nav(&app, &url)
}

#[tauri::command]
pub fn go_back(app: AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("main") {
        win.eval("history.back()").ok();
    }
    Ok(())
}

#[tauri::command]
pub fn go_forward(app: AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("main") {
        win.eval("history.forward()").ok();
    }
    Ok(())
}

// Called by the init script on every external page load to keep state in sync.
#[tauri::command]
pub fn on_page_load(
    app: AppHandle,
    state: State<'_, TabState>,
    url: String,
) -> Result<(), String> {
    let is_local = url.contains("tauri.localhost") || url.starts_with("tauri://");
    if is_local {
        return Ok(());
    }

    let tab_id = {
        let mut manager = state.lock().unwrap();
        manager.active_id.map(|id| {
            if let Some(tab) = manager.get_tab_mut(id) {
                tab.url = url.clone();
            }
            id
        })
    };

    if let Some(tab_id) = tab_id {
        app.emit("navigation-committed", NavigationCommittedPayload { tab_id, url }).ok();
    }
    Ok(())
}

// Called by the init script when the page's <title> changes.
#[tauri::command]
pub fn on_title_change(
    app: AppHandle,
    state: State<'_, TabState>,
    title: String,
) -> Result<(), String> {
    let tab_id = {
        let mut manager = state.lock().unwrap();
        manager.active_id.map(|id| {
            if let Some(tab) = manager.get_tab_mut(id) {
                tab.title = title.clone();
            }
            id
        })
    };

    if let Some(tab_id) = tab_id {
        app.emit("tab-title-changed", TabTitleChangedPayload { tab_id, title }).ok();
    }
    Ok(())
}
