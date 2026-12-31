// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    if std::env::args().any(|a| a == "--cua-mcp") {
        desktop_lib::run_cua_mcp_stdio();
        return;
    }
    desktop_lib::run()
}
