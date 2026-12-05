#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::Manager;

#[tauri::command]
fn signed_updates_available(app: tauri::AppHandle) -> bool {
    #[cfg(target_os = "linux")]
    if app.env().appimage.is_none() {
        return false;
    }
    app.config().plugins.0.get("updater").is_some_and(|config| {
        config
            .get("pubkey")
            .and_then(|key| key.as_str())
            .is_some_and(|key| !key.is_empty())
            && config
                .get("endpoints")
                .and_then(|items| items.as_array())
                .is_some_and(|items| !items.is_empty())
    })
}

#[tauri::command]
fn announce_status(window: tauri::WebviewWindow, message: String, important: bool) -> bool {
    #[cfg(target_os = "linux")]
    {
        use gtk::prelude::*;

        if window.label() != "main"
            || message.is_empty()
            || message.len() > 2048
            || message.contains('\0')
        {
            return false;
        }
        let Some(accessible) = window
            .gtk_window()
            .ok()
            .and_then(|gtk_window| gtk_window.accessible())
        else {
            return false;
        };
        // WebKitGTK may not forward web live-region changes through AT-SPI.
        // ATK 2.50 adds this signal on GTK 3's native accessible object.
        if let Some(signal) =
            gtk::glib::subclass::SignalId::lookup("notification", accessible.type_())
        {
            let politeness = if important { 2_i32 } else { 1_i32 }; // ATK_LIVE_ASSERTIVE / ATK_LIVE_POLITE
            accessible.emit::<()>(signal, &[&message, &politeness]);
            return true;
        }
        false
    }
    #[cfg(not(target_os = "linux"))]
    {
        let _ = (window, message, important);
        false
    }
}

fn main() {
    let context = tauri::generate_context!();
    // GTK 3 uses the GLib program name for Wayland's window ID. Match the
    // desktop launcher ID so KDE can group the window and find its icon.
    #[cfg(target_os = "linux")]
    glib::set_prgname(Some(context.config().identifier.as_str()));

    tauri::Builder::default()
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            announce_status,
            signed_updates_available
        ])
        .run(context)
        .expect("could not start GLB Viewer");
}
