//! Cross-platform OS primitives for Aogiri Computer Use.
//!
//! Zero extra Cargo dependencies:
//! - macOS: direct C ABI links to ApplicationServices, CoreGraphics,
//!   CoreFoundation and Carbon (`#[link(name = "...", kind = "framework")]`),
//!   JXA (`osascript -l JavaScript`) for running apps & bounded AX trees, and
//!   silent `screencapture -x -t png` for screenshots.
//! - Windows: Win32 `user32.dll` FFI for pointer/screen metrics + PowerShell
//!   (hidden console) for app listing, UIAutomation trees and GDI screenshots.
//! - Linux: `xdotool` / `wmctrl` / `grim` / `gnome-screenshot` / `scrot` via
//!   `crate::which`.

use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
pub struct PermissionsStatus {
    pub accessibility: bool,
    pub screen_recording: bool,
    pub secure_input_active: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
pub struct RunningApp {
    pub name: String,
    pub bundle_id: String,
    pub pid: u32,
    pub frontmost: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
pub struct AxNode {
    pub role: String,
    pub title: String,
    pub x: i32,
    pub y: i32,
    pub w: i32,
    pub h: i32,
    pub enabled: bool,
    pub focused: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct ScreenShot {
    pub width: u32,
    pub height: u32,
    pub mime: String,
    pub base64_png: String,
}

/// Reads PNG dimensions from the IHDR chunk (bytes 16..24, big-endian).
pub fn png_dimensions(bytes: &[u8]) -> (u32, u32) {
    if bytes.len() >= 24 && &bytes[0..8] == b"\x89PNG\r\n\x1a\n" {
        let w = u32::from_be_bytes([bytes[16], bytes[17], bytes[18], bytes[19]]);
        let h = u32::from_be_bytes([bytes[20], bytes[21], bytes[22], bytes[23]]);
        return (w, h);
    }
    (0, 0)
}

#[cfg(target_os = "macos")]
mod imp {
    use super::*;
    use base64::Engine as _;
    use std::ffi::c_void;
    use std::process::Command;

    #[repr(C)]
    #[derive(Clone, Copy, Debug)]
    struct CGPoint {
        x: f64,
        y: f64,
    }

    #[repr(C)]
    #[derive(Clone, Copy, Debug)]
    struct CGSize {
        width: f64,
        height: f64,
    }

    #[repr(C)]
    #[derive(Clone, Copy, Debug)]
    struct CGRect {
        origin: CGPoint,
        size: CGSize,
    }

    type CGEventRef = *mut c_void;
    type CGEventSourceRef = *mut c_void;

    const K_CG_HID_EVENT_TAP: u32 = 0;
    const K_CG_MOUSE_EVENT_CLICK_STATE: u32 = 1;
    const K_CG_SCROLL_EVENT_UNIT_PIXEL: u32 = 0;

    const K_CG_EVENT_LEFT_MOUSE_DOWN: u32 = 1;
    const K_CG_EVENT_LEFT_MOUSE_UP: u32 = 2;
    const K_CG_EVENT_RIGHT_MOUSE_DOWN: u32 = 3;
    const K_CG_EVENT_RIGHT_MOUSE_UP: u32 = 4;
    const K_CG_EVENT_MOUSE_MOVED: u32 = 5;
    const K_CG_EVENT_OTHER_MOUSE_DOWN: u32 = 25;
    const K_CG_EVENT_OTHER_MOUSE_UP: u32 = 26;

    const K_CG_MOUSE_BUTTON_LEFT: u32 = 0;
    const K_CG_MOUSE_BUTTON_RIGHT: u32 = 1;
    const K_CG_MOUSE_BUTTON_CENTER: u32 = 2;

    const K_CG_EVENT_FLAG_MASK_SHIFT: u64 = 1 << 17;
    const K_CG_EVENT_FLAG_MASK_CONTROL: u64 = 1 << 18;
    const K_CG_EVENT_FLAG_MASK_ALTERNATE: u64 = 1 << 19;
    const K_CG_EVENT_FLAG_MASK_COMMAND: u64 = 1 << 20;

    #[link(name = "ApplicationServices", kind = "framework")]
    extern "C" {
        fn AXIsProcessTrusted() -> bool;
    }

    #[link(name = "Carbon", kind = "framework")]
    extern "C" {
        fn IsSecureEventInputEnabled() -> bool;
    }

    #[link(name = "CoreFoundation", kind = "framework")]
    extern "C" {
        fn CFRelease(cf: *const c_void);
    }

    #[link(name = "CoreGraphics", kind = "framework")]
    extern "C" {
        fn CGPreflightScreenCaptureAccess() -> bool;
        fn CGRequestScreenCaptureAccess() -> bool;
        fn CGMainDisplayID() -> u32;
        fn CGDisplayBounds(display: u32) -> CGRect;
        fn CGEventCreateMouseEvent(
            source: CGEventSourceRef,
            mouse_type: u32,
            mouse_cursor_position: CGPoint,
            mouse_button: u32,
        ) -> CGEventRef;
        fn CGEventCreateKeyboardEvent(
            source: CGEventSourceRef,
            virtual_key: u16,
            key_down: bool,
        ) -> CGEventRef;
        fn CGEventKeyboardSetUnicodeString(
            event: CGEventRef,
            string_length: usize,
            unicode_string: *const u16,
        );
        fn CGEventCreateScrollWheelEvent(
            source: CGEventSourceRef,
            units: u32,
            wheel_count: u32,
            wheel1: i32,
            wheel2: i32,
        ) -> CGEventRef;
        fn CGEventSetIntegerValueField(event: CGEventRef, field: u32, value: i64);
        fn CGEventSetFlags(event: CGEventRef, flags: u64);
        fn CGEventPost(tap: u32, event: CGEventRef);
    }

    fn key_code(key: &str) -> Option<u16> {
        match key.to_ascii_lowercase().as_str() {
            "a" => Some(0),
            "s" => Some(1),
            "d" => Some(2),
            "f" => Some(3),
            "h" => Some(4),
            "g" => Some(5),
            "z" => Some(6),
            "x" => Some(7),
            "c" => Some(8),
            "v" => Some(9),
            "b" => Some(11),
            "q" => Some(12),
            "w" => Some(13),
            "e" => Some(14),
            "r" => Some(15),
            "y" => Some(16),
            "t" => Some(17),
            "1" => Some(18),
            "2" => Some(19),
            "3" => Some(20),
            "4" => Some(21),
            "6" => Some(22),
            "5" => Some(23),
            "=" => Some(24),
            "9" => Some(25),
            "7" => Some(26),
            "-" => Some(27),
            "8" => Some(28),
            "0" => Some(29),
            "]" => Some(30),
            "o" => Some(31),
            "u" => Some(32),
            "[" => Some(33),
            "i" => Some(34),
            "p" => Some(35),
            "return" | "enter" => Some(36),
            "l" => Some(37),
            "j" => Some(38),
            "'" => Some(39),
            "k" => Some(40),
            ";" => Some(41),
            "\\" => Some(42),
            "," => Some(43),
            "/" => Some(44),
            "n" => Some(45),
            "m" => Some(46),
            "." => Some(47),
            "tab" => Some(48),
            "space" => Some(49),
            "`" => Some(50),
            "backspace" | "delete" => Some(51),
            "escape" | "esc" => Some(53),
            "f1" => Some(122),
            "f2" => Some(120),
            "f3" => Some(99),
            "f4" => Some(118),
            "f5" => Some(96),
            "f6" => Some(97),
            "f7" => Some(98),
            "f8" => Some(100),
            "f9" => Some(101),
            "f10" => Some(109),
            "f11" => Some(103),
            "f12" => Some(111),
            "home" => Some(115),
            "pageup" => Some(116),
            "forwarddelete" => Some(117),
            "end" => Some(119),
            "pagedown" => Some(121),
            "left" | "arrowleft" => Some(123),
            "right" | "arrowright" => Some(124),
            "down" | "arrowdown" => Some(125),
            "up" | "arrowup" => Some(126),
            _ => None,
        }
    }

    fn modifier_flags(modifiers: &[String]) -> u64 {
        let mut flags = 0u64;
        for m in modifiers {
            match m.to_ascii_lowercase().as_str() {
                "cmd" | "command" | "meta" | "super" => flags |= K_CG_EVENT_FLAG_MASK_COMMAND,
                "shift" => flags |= K_CG_EVENT_FLAG_MASK_SHIFT,
                "alt" | "option" | "opt" => flags |= K_CG_EVENT_FLAG_MASK_ALTERNATE,
                "ctrl" | "control" => flags |= K_CG_EVENT_FLAG_MASK_CONTROL,
                _ => {}
            }
        }
        flags
    }

    fn run_jxa(script: &str) -> Result<String, String> {
        let output = Command::new("osascript")
            .args(["-l", "JavaScript", "-e", script])
            .output()
            .map_err(|e| format!("failed to run osascript: {e}"))?;
        if !output.status.success() {
            let err = String::from_utf8_lossy(&output.stderr).trim().to_string();
            return Err(if err.is_empty() {
                "osascript failed".to_string()
            } else {
                err
            });
        }
        Ok(String::from_utf8_lossy(&output.stdout).trim().to_string())
    }

    pub fn check_permissions() -> PermissionsStatus {
        let (accessibility, screen_recording, secure_input_active) = unsafe {
            (
                AXIsProcessTrusted(),
                CGPreflightScreenCaptureAccess(),
                IsSecureEventInputEnabled(),
            )
        };
        PermissionsStatus {
            accessibility,
            screen_recording,
            secure_input_active,
        }
    }

    pub fn request_screen_permission() -> bool {
        unsafe { CGRequestScreenCaptureAccess() }
    }

    pub fn open_privacy_pane(pane: &str) -> Result<(), String> {
        let url = match pane {
            "accessibility" => {
                "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility"
            }
            "screen_recording" | "screen" => {
                "x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture"
            }
            other => return Err(format!("unknown privacy pane: {other}")),
        };
        let status = Command::new("open")
            .arg(url)
            .status()
            .map_err(|e| format!("failed to open System Settings: {e}"))?;
        if status.success() {
            Ok(())
        } else {
            Err("could not open System Settings pane".to_string())
        }
    }

    pub fn list_running_apps() -> Result<Vec<RunningApp>, String> {
        let script = r#"
ObjC.import('AppKit');
const ws = $.NSWorkspace.sharedWorkspace;
const front = ws.frontmostApplication;
const frontPid = front ? front.processIdentifier : -1;
const apps = ws.runningApplications.js;
const out = [];
for (const a of apps) {
  if (a.activationPolicy !== 0) continue;
  const name = a.localizedName ? ObjC.unwrap(a.localizedName) : '';
  const bundle = a.bundleIdentifier ? ObjC.unwrap(a.bundleIdentifier) : '';
  if (!name) continue;
  out.push({ name, bundle_id: bundle, pid: a.processIdentifier, frontmost: a.processIdentifier === frontPid });
}
JSON.stringify(out);
"#;
        let raw = run_jxa(script)?;
        serde_json::from_str(&raw).map_err(|e| format!("failed to parse running apps: {e}"))
    }

    pub fn frontmost_app() -> Option<RunningApp> {
        list_running_apps().ok()?.into_iter().find(|a| a.frontmost)
    }

    pub fn focus_app(target: &str) -> Result<RunningApp, String> {
        let escaped = serde_json::to_string(target).map_err(|e| e.to_string())?;
        let script = format!(
            r#"
ObjC.import('AppKit');
const needle = {escaped}.toLowerCase();
const ws = $.NSWorkspace.sharedWorkspace;
const apps = ws.runningApplications.js;
let hit = null;
for (const a of apps) {{
  if (a.activationPolicy !== 0) continue;
  const name = a.localizedName ? ObjC.unwrap(a.localizedName) : '';
  const bundle = a.bundleIdentifier ? ObjC.unwrap(a.bundleIdentifier) : '';
  if (name.toLowerCase() === needle || bundle.toLowerCase() === needle || name.toLowerCase().includes(needle)) {{
    hit = a;
    break;
  }}
}}
if (!hit) throw new Error('Application not running: ' + needle);
hit.activateWithOptions(3);
JSON.stringify({{
  name: hit.localizedName ? ObjC.unwrap(hit.localizedName) : '',
  bundle_id: hit.bundleIdentifier ? ObjC.unwrap(hit.bundleIdentifier) : '',
  pid: hit.processIdentifier,
  frontmost: true
}});
"#
        );
        let raw = run_jxa(&script)?;
        serde_json::from_str(&raw).map_err(|e| format!("failed to focus app: {e}"))
    }

    pub fn capture_screen() -> Result<ScreenShot, String> {
        let path = std::env::temp_dir().join(format!(
            "aogiri-cua-{}-{}.png",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|d| d.as_nanos())
                .unwrap_or(0)
        ));
        let status = Command::new("screencapture")
            .args(["-x", "-t", "png"])
            .arg(&path)
            .status()
            .map_err(|e| format!("failed to run screencapture: {e}"))?;
        let bytes = std::fs::read(&path).map_err(|e| {
            let _ = std::fs::remove_file(&path);
            if !status.success() {
                "Screen capture failed — grant Screen Recording permission to Aogiri in System Settings.".to_string()
            } else {
                format!("failed to read screenshot: {e}")
            }
        })?;
        let _ = std::fs::remove_file(&path);
        let (mut width, mut height) = png_dimensions(&bytes);
        if width == 0 || height == 0 {
            let bounds = unsafe { CGDisplayBounds(CGMainDisplayID()) };
            width = bounds.size.width.max(0.0) as u32;
            height = bounds.size.height.max(0.0) as u32;
        }
        Ok(ScreenShot {
            width,
            height,
            mime: "image/png".to_string(),
            base64_png: base64::engine::general_purpose::STANDARD.encode(&bytes),
        })
    }

    pub fn read_ax_tree(app_name: Option<&str>, max_nodes: usize) -> Result<Vec<AxNode>, String> {
        let cap = max_nodes.clamp(1, 200);
        let target_json = match app_name {
            Some(n) if !n.trim().is_empty() => {
                serde_json::to_string(n.trim()).map_err(|e| e.to_string())?
            }
            _ => "null".to_string(),
        };
        let script = format!(
            r#"
const se = Application('System Events');
const targetName = {target_json};
const maxNodes = {cap};
let proc = null;
if (targetName) {{
  const matches = se.applicationProcesses.whose({{ name: targetName }});
  if (matches.length > 0) proc = matches[0];
}}
if (!proc) {{
  const front = se.applicationProcesses.whose({{ frontmost: true }});
  if (front.length > 0) proc = front[0];
}}
if (!proc) {{
  JSON.stringify([]);
}} else {{
  const nodes = [];
  function visit(el, depth) {{
    if (nodes.length >= maxNodes || depth > 5) return;
    let role = '';
    try {{ role = String(el.role() || ''); }} catch (_) {{ return; }}
    let title = '';
    try {{ title = String(el.name() || el.title() || el.description() || ''); }} catch (_) {{}}
    let x = 0, y = 0, w = 0, h = 0;
    try {{
      const p = el.position();
      const s = el.size();
      if (p && p.length === 2) {{ x = Math.round(p[0]); y = Math.round(p[1]); }}
      if (s && s.length === 2) {{ w = Math.round(s[0]); h = Math.round(s[1]); }}
    }} catch (_) {{}}
    let enabled = true;
    try {{ enabled = Boolean(el.enabled()); }} catch (_) {{}}
    let focused = false;
    try {{ focused = Boolean(el.focused()); }} catch (_) {{}}
    if (role && (title || (w > 0 && h > 0))) {{
      nodes.push({{ role, title: title.slice(0, 120), x, y, w, h, enabled, focused }});
    }}
    let children = [];
    try {{ children = el.uiElements(); }} catch (_) {{}}
    for (let i = 0; i < children.length && nodes.length < maxNodes; i++) {{
      visit(children[i], depth + 1);
    }}
  }}
  try {{
    const wins = proc.windows();
    if (wins.length > 0) visit(wins[0], 0);
  }} catch (_) {{}}
  JSON.stringify(nodes);
}}
"#
        );
        let raw = run_jxa(&script)?;
        serde_json::from_str(&raw).map_err(|e| format!("failed to parse AX tree: {e}"))
    }

    pub fn click(x: f64, y: f64, button: &str, clicks: u32) -> Result<(), String> {
        let (down_type, up_type, btn) = match button.to_ascii_lowercase().as_str() {
            "right" => (
                K_CG_EVENT_RIGHT_MOUSE_DOWN,
                K_CG_EVENT_RIGHT_MOUSE_UP,
                K_CG_MOUSE_BUTTON_RIGHT,
            ),
            "middle" | "center" => (
                K_CG_EVENT_OTHER_MOUSE_DOWN,
                K_CG_EVENT_OTHER_MOUSE_UP,
                K_CG_MOUSE_BUTTON_CENTER,
            ),
            _ => (
                K_CG_EVENT_LEFT_MOUSE_DOWN,
                K_CG_EVENT_LEFT_MOUSE_UP,
                K_CG_MOUSE_BUTTON_LEFT,
            ),
        };
        let pt = CGPoint { x, y };
        let count = clicks.clamp(1, 3);
        unsafe {
            let mv = CGEventCreateMouseEvent(std::ptr::null_mut(), K_CG_EVENT_MOUSE_MOVED, pt, btn);
            if !mv.is_null() {
                CGEventPost(K_CG_HID_EVENT_TAP, mv);
                CFRelease(mv);
            }
            for i in 1..=count {
                let down = CGEventCreateMouseEvent(std::ptr::null_mut(), down_type, pt, btn);
                let up = CGEventCreateMouseEvent(std::ptr::null_mut(), up_type, pt, btn);
                if down.is_null() || up.is_null() {
                    if !down.is_null() {
                        CFRelease(down);
                    }
                    if !up.is_null() {
                        CFRelease(up);
                    }
                    return Err("failed to create CGEvent mouse event".to_string());
                }
                CGEventSetIntegerValueField(down, K_CG_MOUSE_EVENT_CLICK_STATE, i as i64);
                CGEventSetIntegerValueField(up, K_CG_MOUSE_EVENT_CLICK_STATE, i as i64);
                CGEventPost(K_CG_HID_EVENT_TAP, down);
                CGEventPost(K_CG_HID_EVENT_TAP, up);
                CFRelease(down);
                CFRelease(up);
                std::thread::sleep(std::time::Duration::from_millis(25));
            }
        }
        Ok(())
    }

    pub fn type_text(text: &str) -> Result<(), String> {
        let utf16: Vec<u16> = text.encode_utf16().collect();
        // Post in small chunks so IME / Cocoa text controls do not drop characters.
        for chunk in utf16.chunks(20) {
            unsafe {
                let down = CGEventCreateKeyboardEvent(std::ptr::null_mut(), 0, true);
                let up = CGEventCreateKeyboardEvent(std::ptr::null_mut(), 0, false);
                if down.is_null() || up.is_null() {
                    if !down.is_null() {
                        CFRelease(down);
                    }
                    if !up.is_null() {
                        CFRelease(up);
                    }
                    return Err("failed to create CGEvent keyboard event".to_string());
                }
                CGEventKeyboardSetUnicodeString(down, chunk.len(), chunk.as_ptr());
                CGEventKeyboardSetUnicodeString(up, chunk.len(), chunk.as_ptr());
                CGEventPost(K_CG_HID_EVENT_TAP, down);
                CGEventPost(K_CG_HID_EVENT_TAP, up);
                CFRelease(down);
                CFRelease(up);
            }
            std::thread::sleep(std::time::Duration::from_millis(12));
        }
        Ok(())
    }

    pub fn press_key(key: &str, modifiers: &[String]) -> Result<(), String> {
        let code = key_code(key).ok_or_else(|| format!("unsupported key: {key}"))?;
        let flags = modifier_flags(modifiers);
        unsafe {
            let down = CGEventCreateKeyboardEvent(std::ptr::null_mut(), code, true);
            let up = CGEventCreateKeyboardEvent(std::ptr::null_mut(), code, false);
            if down.is_null() || up.is_null() {
                if !down.is_null() {
                    CFRelease(down);
                }
                if !up.is_null() {
                    CFRelease(up);
                }
                return Err("failed to create CGEvent key event".to_string());
            }
            if flags != 0 {
                CGEventSetFlags(down, flags);
                CGEventSetFlags(up, flags);
            }
            CGEventPost(K_CG_HID_EVENT_TAP, down);
            CGEventPost(K_CG_HID_EVENT_TAP, up);
            CFRelease(down);
            CFRelease(up);
        }
        Ok(())
    }

    pub fn scroll(x: f64, y: f64, dx: i32, dy: i32) -> Result<(), String> {
        let pt = CGPoint { x, y };
        unsafe {
            let mv = CGEventCreateMouseEvent(
                std::ptr::null_mut(),
                K_CG_EVENT_MOUSE_MOVED,
                pt,
                K_CG_MOUSE_BUTTON_LEFT,
            );
            if !mv.is_null() {
                CGEventPost(K_CG_HID_EVENT_TAP, mv);
                CFRelease(mv);
            }
            let ev = CGEventCreateScrollWheelEvent(
                std::ptr::null_mut(),
                K_CG_SCROLL_EVENT_UNIT_PIXEL,
                2,
                dy,
                dx,
            );
            if ev.is_null() {
                return Err("failed to create CGEvent scroll event".to_string());
            }
            CGEventPost(K_CG_HID_EVENT_TAP, ev);
            CFRelease(ev);
        }
        Ok(())
    }
}

#[cfg(target_os = "windows")]
mod imp {
    use super::*;
    use base64::Engine as _;
    use std::process::Command;

    #[link(name = "user32")]
    extern "system" {
        fn SetCursorPos(x: i32, y: i32) -> i32;
        fn mouse_event(flags: u32, dx: u32, dy: u32, data: u32, extra_info: usize);
    }

    const MOUSEEVENTF_LEFTDOWN: u32 = 0x0002;
    const MOUSEEVENTF_LEFTUP: u32 = 0x0004;
    const MOUSEEVENTF_RIGHTDOWN: u32 = 0x0008;
    const MOUSEEVENTF_RIGHTUP: u32 = 0x0010;
    const MOUSEEVENTF_MIDDLEDOWN: u32 = 0x0020;
    const MOUSEEVENTF_MIDDLEUP: u32 = 0x0040;
    const MOUSEEVENTF_WHEEL: u32 = 0x0800;

    fn run_ps(script: &str) -> Result<String, String> {
        let mut cmd = Command::new("powershell");
        crate::no_window(&mut cmd);
        let out = cmd
            .args(["-NoProfile", "-NonInteractive", "-Command", script])
            .output()
            .map_err(|e| format!("failed to run powershell: {e}"))?;
        if !out.status.success() {
            return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
        }
        Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
    }

    pub fn check_permissions() -> PermissionsStatus {
        PermissionsStatus {
            accessibility: true,
            screen_recording: true,
            secure_input_active: false,
        }
    }

    pub fn request_screen_permission() -> bool {
        true
    }

    pub fn open_privacy_pane(_pane: &str) -> Result<(), String> {
        let mut cmd = Command::new("cmd");
        crate::no_window(&mut cmd);
        cmd.args(["/C", "start", "ms-settings:privacy"])
            .status()
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn list_running_apps() -> Result<Vec<RunningApp>, String> {
        let raw = run_ps(
            "Get-Process | Where-Object { $_.MainWindowTitle -ne '' } | Select-Object @{n='name';e={$_.ProcessName}}, @{n='bundle_id';e={$_.ProcessName}}, @{n='pid';e={$_.Id}}, @{n='frontmost';e={$false}} | ConvertTo-Json -Compress",
        )?;
        if raw.is_empty() {
            return Ok(vec![]);
        }
        if raw.starts_with('[') {
            serde_json::from_str(&raw).map_err(|e| e.to_string())
        } else {
            let one: RunningApp = serde_json::from_str(&raw).map_err(|e| e.to_string())?;
            Ok(vec![one])
        }
    }

    pub fn frontmost_app() -> Option<RunningApp> {
        list_running_apps().ok()?.into_iter().next()
    }

    pub fn focus_app(target: &str) -> Result<RunningApp, String> {
        let apps = list_running_apps()?;
        let needle = target.to_ascii_lowercase();
        let hit = apps
            .into_iter()
            .find(|a| a.name.to_ascii_lowercase().contains(&needle))
            .ok_or_else(|| format!("Application not running: {target}"))?;
        let script = format!(
            "(New-Object -ComObject WScript.Shell).AppActivate({}) | Out-Null",
            hit.pid
        );
        run_ps(&script)?;
        Ok(RunningApp {
            frontmost: true,
            ..hit
        })
    }

    pub fn capture_screen() -> Result<ScreenShot, String> {
        let path = std::env::temp_dir().join(format!("aogiri-cua-{}.png", std::process::id()));
        let path_str = path.to_string_lossy().replace('\'', "''");
        let script = format!(
            "Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $b=[System.Windows.Forms.SystemInformation]::VirtualScreen; $bmp=New-Object System.Drawing.Bitmap $b.Width,$b.Height; $g=[System.Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen($b.Left,$b.Top,0,0,$bmp.Size); $bmp.Save('{path_str}',[System.Drawing.Imaging.ImageFormat]::Png); $g.Dispose(); $bmp.Dispose()"
        );
        run_ps(&script)?;
        let bytes = std::fs::read(&path).map_err(|e| e.to_string())?;
        let _ = std::fs::remove_file(&path);
        let (width, height) = png_dimensions(&bytes);
        Ok(ScreenShot {
            width,
            height,
            mime: "image/png".to_string(),
            base64_png: base64::engine::general_purpose::STANDARD.encode(&bytes),
        })
    }

    pub fn read_ax_tree(_app_name: Option<&str>, _max_nodes: usize) -> Result<Vec<AxNode>, String> {
        Ok(vec![])
    }

    pub fn click(x: f64, y: f64, button: &str, clicks: u32) -> Result<(), String> {
        let (down, up) = match button.to_ascii_lowercase().as_str() {
            "right" => (MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_RIGHTUP),
            "middle" | "center" => (MOUSEEVENTF_MIDDLEDOWN, MOUSEEVENTF_MIDDLEUP),
            _ => (MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP),
        };
        unsafe {
            SetCursorPos(x as i32, y as i32);
            for _ in 0..clicks.clamp(1, 3) {
                mouse_event(down, 0, 0, 0, 0);
                mouse_event(up, 0, 0, 0, 0);
            }
        }
        Ok(())
    }

    pub fn type_text(text: &str) -> Result<(), String> {
        let escaped = text.replace('\'', "''");
        let script = format!(
            "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('{escaped}')"
        );
        run_ps(&script)?;
        Ok(())
    }

    pub fn press_key(key: &str, modifiers: &[String]) -> Result<(), String> {
        let mut prefix = String::new();
        for m in modifiers {
            match m.to_ascii_lowercase().as_str() {
                "ctrl" | "control" => prefix.push('^'),
                "shift" => prefix.push('+'),
                "alt" | "option" => prefix.push('%'),
                _ => {}
            }
        }
        let token = match key.to_ascii_lowercase().as_str() {
            "return" | "enter" => "{ENTER}".to_string(),
            "tab" => "{TAB}".to_string(),
            "escape" | "esc" => "{ESC}".to_string(),
            "backspace" | "delete" => "{BACKSPACE}".to_string(),
            "up" => "{UP}".to_string(),
            "down" => "{DOWN}".to_string(),
            "left" => "{LEFT}".to_string(),
            "right" => "{RIGHT}".to_string(),
            other => other.to_string(),
        };
        type_text(&format!("{prefix}{token}"))
    }

    pub fn scroll(x: f64, y: f64, _dx: i32, dy: i32) -> Result<(), String> {
        unsafe {
            SetCursorPos(x as i32, y as i32);
            mouse_event(MOUSEEVENTF_WHEEL, 0, 0, (dy * 120) as u32, 0);
        }
        Ok(())
    }
}

#[cfg(target_os = "linux")]
mod imp {
    use super::*;
    use base64::Engine as _;
    use std::process::Command;

    pub fn check_permissions() -> PermissionsStatus {
        let has_input = crate::which("xdotool").is_some() || crate::which("ydotool").is_some();
        let has_shot = crate::which("grim").is_some()
            || crate::which("gnome-screenshot").is_some()
            || crate::which("scrot").is_some();
        PermissionsStatus {
            accessibility: has_input,
            screen_recording: has_shot,
            secure_input_active: false,
        }
    }

    pub fn request_screen_permission() -> bool {
        check_permissions().screen_recording
    }

    pub fn open_privacy_pane(_pane: &str) -> Result<(), String> {
        Ok(())
    }

    pub fn list_running_apps() -> Result<Vec<RunningApp>, String> {
        if let Some(wmctrl) = crate::which("wmctrl") {
            let out = Command::new(wmctrl)
                .args(["-lp"])
                .output()
                .map_err(|e| e.to_string())?;
            let text = String::from_utf8_lossy(&out.stdout);
            let apps = text
                .lines()
                .filter_map(|line| {
                    let mut parts = line.split_whitespace();
                    let _win = parts.next()?;
                    let _desk = parts.next()?;
                    let pid = parts.next()?.parse::<u32>().ok()?;
                    let _host = parts.next()?;
                    let title = parts.collect::<Vec<_>>().join(" ");
                    if title.is_empty() {
                        None
                    } else {
                        Some(RunningApp {
                            name: title.clone(),
                            bundle_id: title,
                            pid,
                            frontmost: false,
                        })
                    }
                })
                .collect();
            return Ok(apps);
        }
        Ok(vec![])
    }

    pub fn frontmost_app() -> Option<RunningApp> {
        list_running_apps().ok()?.into_iter().next()
    }

    pub fn focus_app(target: &str) -> Result<RunningApp, String> {
        let xdotool = crate::which("xdotool")
            .ok_or_else(|| "xdotool is required for Computer Use on Linux".to_string())?;
        let status = Command::new(xdotool)
            .args(["search", "--name", target, "windowactivate"])
            .status()
            .map_err(|e| e.to_string())?;
        if !status.success() {
            return Err(format!("could not focus app: {target}"));
        }
        Ok(RunningApp {
            name: target.to_string(),
            bundle_id: target.to_string(),
            pid: 0,
            frontmost: true,
        })
    }

    pub fn capture_screen() -> Result<ScreenShot, String> {
        let path = std::env::temp_dir().join(format!("aogiri-cua-{}.png", std::process::id()));
        let status = if let Some(grim) = crate::which("grim") {
            Command::new(grim).arg(&path).status()
        } else if let Some(scrot) = crate::which("scrot") {
            Command::new(scrot).arg(&path).status()
        } else if let Some(gnome) = crate::which("gnome-screenshot") {
            Command::new(gnome).args(["-f"]).arg(&path).status()
        } else {
            return Err("No screenshot tool found (grim / scrot / gnome-screenshot)".to_string());
        }
        .map_err(|e| e.to_string())?;
        if !status.success() {
            let _ = std::fs::remove_file(&path);
            return Err("screenshot command failed".to_string());
        }
        let bytes = std::fs::read(&path).map_err(|e| e.to_string())?;
        let _ = std::fs::remove_file(&path);
        let (width, height) = png_dimensions(&bytes);
        Ok(ScreenShot {
            width,
            height,
            mime: "image/png".to_string(),
            base64_png: base64::engine::general_purpose::STANDARD.encode(&bytes),
        })
    }

    pub fn read_ax_tree(_app_name: Option<&str>, _max_nodes: usize) -> Result<Vec<AxNode>, String> {
        Ok(vec![])
    }

    pub fn click(x: f64, y: f64, button: &str, clicks: u32) -> Result<(), String> {
        let xdotool = crate::which("xdotool")
            .ok_or_else(|| "xdotool is required for Computer Use on Linux".to_string())?;
        let btn = match button.to_ascii_lowercase().as_str() {
            "right" => "3",
            "middle" | "center" => "2",
            _ => "1",
        };
        let status = Command::new(xdotool)
            .args([
                "mousemove",
                &format!("{}", x as i32),
                &format!("{}", y as i32),
                "click",
                "--repeat",
                &format!("{}", clicks.clamp(1, 3)),
                btn,
            ])
            .status()
            .map_err(|e| e.to_string())?;
        if status.success() {
            Ok(())
        } else {
            Err("xdotool click failed".to_string())
        }
    }

    pub fn type_text(text: &str) -> Result<(), String> {
        let xdotool = crate::which("xdotool")
            .ok_or_else(|| "xdotool is required for Computer Use on Linux".to_string())?;
        let status = Command::new(xdotool)
            .args(["type", "--", text])
            .status()
            .map_err(|e| e.to_string())?;
        if status.success() {
            Ok(())
        } else {
            Err("xdotool type failed".to_string())
        }
    }

    pub fn press_key(key: &str, modifiers: &[String]) -> Result<(), String> {
        let xdotool = crate::which("xdotool")
            .ok_or_else(|| "xdotool is required for Computer Use on Linux".to_string())?;
        let mut combo: Vec<String> = modifiers.to_vec();
        combo.push(key.to_string());
        let status = Command::new(xdotool)
            .args(["key", &combo.join("+")])
            .status()
            .map_err(|e| e.to_string())?;
        if status.success() {
            Ok(())
        } else {
            Err("xdotool key failed".to_string())
        }
    }

    pub fn scroll(x: f64, y: f64, _dx: i32, dy: i32) -> Result<(), String> {
        let xdotool = crate::which("xdotool")
            .ok_or_else(|| "xdotool is required for Computer Use on Linux".to_string())?;
        let btn = if dy >= 0 { "4" } else { "5" };
        let status = Command::new(xdotool)
            .args([
                "mousemove",
                &format!("{}", x as i32),
                &format!("{}", y as i32),
                "click",
                "--repeat",
                "3",
                btn,
            ])
            .status()
            .map_err(|e| e.to_string())?;
        if status.success() {
            Ok(())
        } else {
            Err("xdotool scroll failed".to_string())
        }
    }
}

pub use imp::{
    capture_screen, check_permissions, click, focus_app, frontmost_app, list_running_apps,
    open_privacy_pane, press_key, read_ax_tree, request_screen_permission, scroll, type_text,
};

#[cfg(test)]
mod tests {
    use super::png_dimensions;

    #[test]
    fn parses_png_ihdr_dimensions() {
        let mut buf = vec![0x89, b'P', b'N', b'G', 0x0d, 0x0a, 0x1a, 0x0a];
        buf.extend_from_slice(&13u32.to_be_bytes());
        buf.extend_from_slice(b"IHDR");
        buf.extend_from_slice(&2880u32.to_be_bytes());
        buf.extend_from_slice(&1800u32.to_be_bytes());
        assert_eq!(png_dimensions(&buf), (2880, 1800));
        assert_eq!(png_dimensions(b"not a png"), (0, 0));
    }
}
