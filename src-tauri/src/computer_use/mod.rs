//! Aogiri Computer Use runtime, immutable Rust safety guardrails, audit ring
//! buffer, and Tauri commands.

pub mod bridge;
pub mod platform;

use std::collections::VecDeque;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Condvar, Mutex, OnceLock};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter};

pub use platform::{PermissionsStatus, RunningApp};

const AUDIT_CAP: usize = 50;
const APPROVAL_TIMEOUT: Duration = Duration::from_secs(60);
const TAKEOVER_TIMEOUT: Duration = Duration::from_secs(300);

/// Hardcoded sensitive apps/surfaces that Computer Use must NEVER control or
/// type into regardless of user allowlist settings.
pub const PROTECTED_TOKENS: &[&str] = &[
    "1password",
    "com.1password",
    "com.agilebits",
    "bitwarden",
    "com.bitwarden",
    "dashlane",
    "com.dashlane",
    "lastpass",
    "com.lastpass",
    "keychain",
    "com.apple.keychainaccess",
    "securityagent",
    "com.apple.securityagent",
    "localauthentication",
    "com.apple.localauthentication",
    "com.apple.systempreferences",
    "com.apple.settings",
    "com.apple.passwords",
    "keepass",
    "credential",
    "钥匙串",
    "系统设置",
    "密码",
];

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AllowedApp {
    pub id: String,
    pub name: String,
    pub bundle_id: String,
    pub enabled: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CuaConfig {
    pub enabled: bool,
    /// `"hybrid-ax"` or `"vision-only"`
    pub engine_mode: String,
    /// `"allowlist"`, `"always-ask"`, or `"observe-only"`
    pub approval_mode: String,
    pub allowed_apps: Vec<AllowedApp>,
    pub show_click_overlay: bool,
    pub browser_prefer_cdp: bool,
    /// `"double-esc"` or `"cmd-shift-dot"`
    pub takeover_hotkey: String,
}

impl Default for CuaConfig {
    fn default() -> Self {
        Self {
            enabled: false,
            engine_mode: "hybrid-ax".to_string(),
            approval_mode: "allowlist".to_string(),
            allowed_apps: vec![
                AllowedApp {
                    id: "chrome".to_string(),
                    name: "Google Chrome".to_string(),
                    bundle_id: "com.google.Chrome".to_string(),
                    enabled: true,
                },
                AllowedApp {
                    id: "safari".to_string(),
                    name: "Safari".to_string(),
                    bundle_id: "com.apple.Safari".to_string(),
                    enabled: true,
                },
                AllowedApp {
                    id: "finder".to_string(),
                    name: "Finder".to_string(),
                    bundle_id: "com.apple.finder".to_string(),
                    enabled: true,
                },
                AllowedApp {
                    id: "vscode".to_string(),
                    name: "Visual Studio Code".to_string(),
                    bundle_id: "com.microsoft.VSCode".to_string(),
                    enabled: true,
                },
                AllowedApp {
                    id: "figma".to_string(),
                    name: "Figma".to_string(),
                    bundle_id: "com.figma.Desktop".to_string(),
                    enabled: true,
                },
                AllowedApp {
                    id: "notes".to_string(),
                    name: "备忘录".to_string(),
                    bundle_id: "com.apple.Notes".to_string(),
                    enabled: false,
                },
                AllowedApp {
                    id: "terminal".to_string(),
                    name: "Terminal".to_string(),
                    bundle_id: "com.apple.Terminal".to_string(),
                    enabled: false,
                },
            ],
            show_click_overlay: true,
            browser_prefer_cdp: true,
            takeover_hotkey: "double-esc".to_string(),
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CuaAuditEntry {
    pub id: u64,
    pub ts_ms: u64,
    pub tool: String,
    pub app: String,
    pub summary: String,
    pub allowed: bool,
    pub error: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CuaStatus {
    pub config: CuaConfig,
    pub permissions: PermissionsStatus,
    pub bridge_ready: bool,
    pub bridge_port: Option<u16>,
    pub mcp_executable: String,
    pub protected_surfaces: Vec<String>,
    pub audit: Vec<CuaAuditEntry>,
    pub paused: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CuaSelfTestResult {
    pub ok: bool,
    pub permissions: PermissionsStatus,
    pub screen_width: u32,
    pub screen_height: u32,
    pub frontmost_app: String,
    pub ax_node_count: usize,
    pub bridge_port: Option<u16>,
    pub message: String,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum GuardDecision {
    Allow,
    RequireApproval,
    Deny(String),
}

struct PendingWaiter {
    id: String,
    decision: Option<bool>,
}

struct CuaRuntime {
    config: Mutex<CuaConfig>,
    app_handle: Mutex<Option<AppHandle>>,
    aborted: AtomicBool,
    paused: AtomicBool,
    next_id: AtomicU64,
    bridge_port: Mutex<Option<u16>>,
    audit: Mutex<VecDeque<CuaAuditEntry>>,
    waiter: Mutex<Option<PendingWaiter>>,
    waiter_cv: Condvar,
}

fn runtime() -> &'static CuaRuntime {
    static RT: OnceLock<CuaRuntime> = OnceLock::new();
    RT.get_or_init(|| CuaRuntime {
        config: Mutex::new(load_config()),
        app_handle: Mutex::new(None),
        aborted: AtomicBool::new(false),
        paused: AtomicBool::new(false),
        next_id: AtomicU64::new(1),
        bridge_port: Mutex::new(None),
        audit: Mutex::new(VecDeque::with_capacity(AUDIT_CAP)),
        waiter: Mutex::new(None),
        waiter_cv: Condvar::new(),
    })
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

pub fn lynshen_dir() -> Option<PathBuf> {
    let home = std::env::var_os("HOME").or_else(|| std::env::var_os("USERPROFILE"))?;
    Some(PathBuf::from(home).join(".lynshen"))
}

fn config_path() -> Option<PathBuf> {
    Some(lynshen_dir()?.join("computer-use.json"))
}

fn load_config() -> CuaConfig {
    let Some(path) = config_path() else {
        return CuaConfig::default();
    };
    std::fs::read_to_string(&path)
        .ok()
        .and_then(|s| serde_json::from_str::<CuaConfig>(&s).ok())
        .unwrap_or_default()
}

fn save_config(cfg: &CuaConfig) -> Result<(), String> {
    let Some(path) = config_path() else {
        return Err("cannot determine home directory".to_string());
    };
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let tmp = path.with_extension("json.tmp");
    let data = serde_json::to_string_pretty(cfg).map_err(|e| e.to_string())?;
    std::fs::write(&tmp, data).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, &path).map_err(|e| e.to_string())
}

fn emit_event(payload: Value) {
    if let Ok(guard) = runtime().app_handle.lock() {
        if let Some(app) = guard.as_ref() {
            let _ = app.emit("cua-event", payload);
        }
    }
}

fn push_audit(tool: &str, app: &str, summary: &str, allowed: bool, error: Option<String>) {
    let rt = runtime();
    let entry = CuaAuditEntry {
        id: rt.next_id.fetch_add(1, Ordering::Relaxed),
        ts_ms: now_ms(),
        tool: tool.to_string(),
        app: app.to_string(),
        summary: summary.to_string(),
        allowed,
        error,
    };
    if let Ok(mut list) = rt.audit.lock() {
        if list.len() >= AUDIT_CAP {
            list.pop_back();
        }
        list.push_front(entry);
    }
}

pub fn set_bridge_port(port: Option<u16>) {
    if let Ok(mut p) = runtime().bridge_port.lock() {
        *p = port;
    }
}

pub fn init_app_handle(app: AppHandle) {
    if let Ok(mut slot) = runtime().app_handle.lock() {
        *slot = Some(app.clone());
    }
    let enabled = runtime().config.lock().map(|c| c.enabled).unwrap_or(false);
    if enabled {
        let _ = bridge::ensure_bridge_running();
    }
}

pub fn cleanup_bridge_file() {
    bridge::remove_bridge_file();
}

pub fn is_protected_identity(name: &str, bundle_id: &str) -> bool {
    let n = name.to_ascii_lowercase();
    let b = bundle_id.to_ascii_lowercase();
    PROTECTED_TOKENS
        .iter()
        .any(|tok| n.contains(tok) || b.contains(tok))
}

pub fn is_read_only_tool(tool: &str) -> bool {
    matches!(tool, "cua_list_apps" | "cua_screenshot" | "cua_ax_tree")
}

pub fn is_dangerous_shortcut(key: &str, modifiers: &[String]) -> bool {
    let k = key.to_ascii_lowercase();
    let has_cmd = modifiers
        .iter()
        .any(|m| matches!(m.to_ascii_lowercase().as_str(), "cmd" | "command" | "meta" | "super"));
    let has_ctrl = modifiers
        .iter()
        .any(|m| matches!(m.to_ascii_lowercase().as_str(), "ctrl" | "control"));
    let has_alt = modifiers
        .iter()
        .any(|m| matches!(m.to_ascii_lowercase().as_str(), "alt" | "option" | "opt"));
    (has_cmd && has_alt && (k == "esc" || k == "escape"))
        || (has_ctrl && has_alt && (k == "delete" || k == "del"))
}

/// Pure immutable Rust safety guardrail evaluated before every tool execution.
pub fn check_action_guard(
    config: &CuaConfig,
    tool: &str,
    target_app: Option<(&str, &str)>,
    secure_input: bool,
    aborted: bool,
    key_combo: Option<(&str, &[String])>,
) -> GuardDecision {
    if aborted {
        return GuardDecision::Deny("已被用户紧急接管并停止".to_string());
    }
    if !config.enabled {
        return GuardDecision::Deny("Computer Use 当前已停用".to_string());
    }
    if let Some((name, bundle_id)) = target_app {
        if is_protected_identity(name, bundle_id) && !is_read_only_tool(tool) {
            return GuardDecision::Deny(format!("安全策略禁止操控受保护应用：{name}"));
        }
        if is_protected_identity(name, bundle_id) && tool == "cua_ax_tree" {
            return GuardDecision::Deny(format!("安全策略禁止读取受保护应用界面：{name}"));
        }
    }
    if secure_input && matches!(tool, "cua_type" | "cua_key") {
        return GuardDecision::Deny("检测到系统安全输入模式（密码框），已禁止键入".to_string());
    }
    if let Some((key, mods)) = key_combo {
        if tool == "cua_key" && is_dangerous_shortcut(key, mods) {
            return GuardDecision::Deny("已拦截高危系统快捷键".to_string());
        }
    }
    if is_read_only_tool(tool) {
        return GuardDecision::Allow;
    }
    if tool == "cua_wait_for_user" {
        return GuardDecision::Allow;
    }
    match config.approval_mode.as_str() {
        "observe-only" => GuardDecision::Deny("当前处于「仅观察」模式，禁止执行交互操作".to_string()),
        "always-ask" => GuardDecision::RequireApproval,
        _ => {
            // allowlist mode
            let Some((name, bundle_id)) = target_app else {
                return GuardDecision::Deny("无法确认当前前台应用，已拒绝操作".to_string());
            };
            let allowed = config.allowed_apps.iter().any(|a| {
                a.enabled
                    && ((!a.bundle_id.is_empty() && a.bundle_id.eq_ignore_ascii_case(bundle_id))
                        || a.name.eq_ignore_ascii_case(name))
            });
            if allowed {
                GuardDecision::Allow
            } else {
                GuardDecision::Deny(format!("应用「{name}」不在允许操控的白名单中"))
            }
        }
    }
}

fn wait_for_user_response(kind: &str, app: &str, summary: &str, timeout: Duration) -> Result<bool, String> {
    let rt = runtime();
    let req_id = format!("cua-{}", rt.next_id.fetch_add(1, Ordering::Relaxed));
    {
        let mut slot = rt.waiter.lock().map_err(|_| "lock poisoned".to_string())?;
        *slot = Some(PendingWaiter {
            id: req_id.clone(),
            decision: None,
        });
    }
    emit_event(json!({
        "kind": kind,
        "id": req_id,
        "app": app,
        "summary": summary
    }));

    let start = std::time::Instant::now();
    let mut slot = rt.waiter.lock().map_err(|_| "lock poisoned".to_string())?;
    loop {
        if rt.aborted.load(Ordering::SeqCst) {
            *slot = None;
            return Err("已被用户紧急接管并停止".to_string());
        }
        if let Some(w) = slot.as_ref() {
            if w.id == req_id {
                if let Some(dec) = w.decision {
                    *slot = None;
                    return Ok(dec);
                }
            }
        } else {
            return Err("审批已取消".to_string());
        }
        let elapsed = start.elapsed();
        if elapsed >= timeout {
            *slot = None;
            return Err("等待用户响应超时".to_string());
        }
        let wait_for = (timeout - elapsed).min(Duration::from_millis(250));
        let (next_slot, _) = rt
            .waiter_cv
            .wait_timeout(slot, wait_for)
            .map_err(|_| "condvar error".to_string())?;
        slot = next_slot;
    }
}

fn summarize_tool(tool: &str, args: &Value) -> String {
    match tool {
        "cua_list_apps" => "读取运行中的应用列表".to_string(),
        "cua_screenshot" => "截取当前屏幕图像".to_string(),
        "cua_ax_tree" => {
            let app = args.get("app").and_then(Value::as_str).unwrap_or("当前应用");
            format!("读取「{app}」AX 语义树")
        }
        "cua_focus_app" => {
            let app = args.get("app").and_then(Value::as_str).unwrap_or("");
            format!("聚焦应用「{app}」")
        }
        "cua_click" => {
            let x = args.get("x").and_then(Value::as_f64).unwrap_or(0.0) as i32;
            let y = args.get("y").and_then(Value::as_f64).unwrap_or(0.0) as i32;
            format!("点击坐标 ({x}, {y})")
        }
        "cua_type" => {
            let len = args
                .get("text")
                .and_then(Value::as_str)
                .map(|s| s.chars().count())
                .unwrap_or(0);
            format!("键入文本（{len} 个字符）")
        }
        "cua_key" => {
            let key = args.get("key").and_then(Value::as_str).unwrap_or("");
            format!("按键 {key}")
        }
        "cua_scroll" => {
            let dy = args.get("dy").and_then(Value::as_i64).unwrap_or(0);
            format!("滚动（dy={dy}）")
        }
        "cua_wait_for_user" => args
            .get("reason")
            .and_then(Value::as_str)
            .unwrap_or("等待用户接管完成")
            .to_string(),
        _ => tool.to_string(),
    }
}

/// Core tool dispatcher called by the loopback RPC bridge and self-test.
pub fn execute_tool(tool: &str, args: &Value) -> Result<Value, String> {
    let rt = runtime();
    // Reset abort flag only when a user explicitly starts/enables; read-only
    // self-tests check config directly.
    let cfg = rt.config.lock().map_err(|_| "lock poisoned".to_string())?.clone();
    let perms = platform::check_permissions();
    let summary = summarize_tool(tool, args);

    // Pause loop (allows emergency stop to break cleanly).
    while rt.paused.load(Ordering::SeqCst) && !is_read_only_tool(tool) {
        if rt.aborted.load(Ordering::SeqCst) {
            return Err("已被用户紧急接管并停止".to_string());
        }
        std::thread::sleep(Duration::from_millis(120));
    }

    let front = if tool == "cua_list_apps" || tool == "cua_screenshot" {
        None
    } else {
        platform::frontmost_app()
    };

    let target_identity: Option<(String, String)> = if tool == "cua_focus_app" {
        let req = args.get("app").and_then(Value::as_str).unwrap_or("");
        if let Ok(apps) = platform::list_running_apps() {
            let needle = req.to_ascii_lowercase();
            apps.into_iter()
                .find(|a| {
                    a.name.to_ascii_lowercase() == needle
                        || a.bundle_id.to_ascii_lowercase() == needle
                        || a.name.to_ascii_lowercase().contains(&needle)
                })
                .map(|a| (a.name, a.bundle_id))
                .or_else(|| Some((req.to_string(), req.to_string())))
        } else {
            Some((req.to_string(), req.to_string()))
        }
    } else {
        front.as_ref().map(|a| (a.name.clone(), a.bundle_id.clone()))
    };

    let mods_vec: Vec<String> = args
        .get("modifiers")
        .and_then(Value::as_array)
        .map(|arr| {
            arr.iter()
                .filter_map(Value::as_str)
                .map(ToString::to_string)
                .collect()
        })
        .unwrap_or_default();
    let key_combo = args
        .get("key")
        .and_then(Value::as_str)
        .map(|k| (k, mods_vec.as_slice()));

    let decision = check_action_guard(
        &cfg,
        tool,
        target_identity.as_ref().map(|(n, b)| (n.as_str(), b.as_str())),
        perms.secure_input_active,
        rt.aborted.load(Ordering::SeqCst),
        key_combo,
    );

    let app_label = target_identity
        .as_ref()
        .map(|(n, _)| n.clone())
        .unwrap_or_else(|| "桌面".to_string());

    match decision {
        GuardDecision::Deny(reason) => {
            push_audit(tool, &app_label, &summary, false, Some(reason.clone()));
            return Err(reason);
        }
        GuardDecision::RequireApproval => {
            let approved = wait_for_user_response("approval_request", &app_label, &summary, APPROVAL_TIMEOUT)?;
            if !approved {
                let reason = "用户已拒绝本次操作".to_string();
                push_audit(tool, &app_label, &summary, false, Some(reason.clone()));
                return Err(reason);
            }
        }
        GuardDecision::Allow => {}
    }

    emit_event(json!({
        "kind": "step_start",
        "tool": tool,
        "app": app_label,
        "summary": summary
    }));

    let result: Result<Value, String> = match tool {
        "cua_list_apps" => {
            let apps = platform::list_running_apps()?;
            Ok(json!({ "apps": apps }))
        }
        "cua_screenshot" => {
            let shot = platform::capture_screen()?;
            Ok(json!({
                "width": shot.width,
                "height": shot.height,
                "mime": shot.mime,
                "base64Png": shot.base64_png
            }))
        }
        "cua_ax_tree" => {
            let app_opt = args.get("app").and_then(Value::as_str);
            let max_nodes = args.get("maxNodes").and_then(Value::as_u64).unwrap_or(100) as usize;
            let nodes = platform::read_ax_tree(app_opt, max_nodes)?;
            Ok(json!({ "app": app_label, "nodes": nodes }))
        }
        "cua_focus_app" => {
            let target = args
                .get("app")
                .and_then(Value::as_str)
                .ok_or_else(|| "missing required argument: app".to_string())?;
            let app = platform::focus_app(target)?;
            Ok(json!({ "app": app }))
        }
        "cua_click" => {
            let x = args
                .get("x")
                .and_then(Value::as_f64)
                .ok_or_else(|| "missing required argument: x".to_string())?;
            let y = args
                .get("y")
                .and_then(Value::as_f64)
                .ok_or_else(|| "missing required argument: y".to_string())?;
            let button = args.get("button").and_then(Value::as_str).unwrap_or("left");
            let clicks = args.get("clicks").and_then(Value::as_u64).unwrap_or(1) as u32;
            platform::click(x, y, button, clicks)?;
            Ok(json!({ "ok": true, "x": x, "y": y, "button": button, "clicks": clicks }))
        }
        "cua_type" => {
            let text = args
                .get("text")
                .and_then(Value::as_str)
                .ok_or_else(|| "missing required argument: text".to_string())?;
            platform::type_text(text)?;
            Ok(json!({ "ok": true, "chars": text.chars().count() }))
        }
        "cua_key" => {
            let key = args
                .get("key")
                .and_then(Value::as_str)
                .ok_or_else(|| "missing required argument: key".to_string())?;
            platform::press_key(key, &mods_vec)?;
            Ok(json!({ "ok": true, "key": key, "modifiers": mods_vec }))
        }
        "cua_scroll" => {
            let x = args.get("x").and_then(Value::as_f64).unwrap_or(0.0);
            let y = args.get("y").and_then(Value::as_f64).unwrap_or(0.0);
            let dx = args.get("dx").and_then(Value::as_i64).unwrap_or(0) as i32;
            let dy = args.get("dy").and_then(Value::as_i64).unwrap_or(0) as i32;
            platform::scroll(x, y, dx, dy)?;
            Ok(json!({ "ok": true, "x": x, "y": y, "dx": dx, "dy": dy }))
        }
        "cua_wait_for_user" => {
            let reason = args
                .get("reason")
                .and_then(Value::as_str)
                .unwrap_or("请完成需要手动处理的步骤后点击继续");
            let continued = wait_for_user_response("takeover_wait", &app_label, reason, TAKEOVER_TIMEOUT)?;
            if continued {
                Ok(json!({ "ok": true, "status": "resumed" }))
            } else {
                Err("用户已取消接管任务".to_string())
            }
        }
        other => Err(format!("unknown computer use tool: {other}")),
    };

    match &result {
        Ok(_) => {
            push_audit(tool, &app_label, &summary, true, None);
            emit_event(json!({ "kind": "step_done", "tool": tool, "app": app_label, "summary": summary }));
        }
        Err(err) => {
            push_audit(tool, &app_label, &summary, false, Some(err.clone()));
            emit_event(json!({ "kind": "step_error", "tool": tool, "app": app_label, "error": err }));
        }
    }
    result
}

fn current_status() -> CuaStatus {
    let rt = runtime();
    let config = rt.config.lock().map(|c| c.clone()).unwrap_or_default();
    let bridge_port = rt.bridge_port.lock().ok().and_then(|p| *p);
    let audit = rt
        .audit
        .lock()
        .map(|list| list.iter().cloned().collect())
        .unwrap_or_default();
    let exe = std::env::current_exe()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_else(|_| "Aogiri".to_string());
    CuaStatus {
        config,
        permissions: platform::check_permissions(),
        bridge_ready: bridge_port.is_some(),
        bridge_port,
        mcp_executable: exe,
        protected_surfaces: vec![
            "1Password".to_string(),
            "Bitwarden / Dashlane / LastPass".to_string(),
            "钥匙串访问 (Keychain)".to_string(),
            "系统设置 · 密码".to_string(),
            "系统安全输入（密码框）".to_string(),
        ],
        audit,
        paused: rt.paused.load(Ordering::SeqCst),
    }
}

#[tauri::command(async)]
pub fn cua_status() -> CuaStatus {
    current_status()
}

#[tauri::command(async)]
pub fn cua_config_set(config: CuaConfig) -> Result<CuaStatus, String> {
    let rt = runtime();
    save_config(&config)?;
    let enable = config.enabled;
    {
        let mut slot = rt.config.lock().map_err(|_| "lock poisoned".to_string())?;
        *slot = config;
    }
    if enable {
        rt.aborted.store(false, Ordering::SeqCst);
        let _ = bridge::ensure_bridge_running();
    } else {
        rt.aborted.store(true, Ordering::SeqCst);
        rt.waiter_cv.notify_all();
    }
    Ok(current_status())
}

#[tauri::command(async)]
pub fn cua_open_privacy_pane(pane: String) -> Result<(), String> {
    platform::open_privacy_pane(&pane)
}

#[tauri::command(async)]
pub fn cua_request_screen_permission() -> PermissionsStatus {
    let _ = platform::request_screen_permission();
    platform::check_permissions()
}

#[tauri::command(async)]
pub fn cua_list_apps() -> Result<Vec<RunningApp>, String> {
    platform::list_running_apps()
}

#[tauri::command(async)]
pub fn cua_self_test() -> Result<CuaSelfTestResult, String> {
    let permissions = platform::check_permissions();
    let frontmost = platform::frontmost_app();
    let front_name = frontmost
        .as_ref()
        .map(|a| a.name.clone())
        .unwrap_or_else(|| "未知".to_string());
    let (screen_width, screen_height) = platform::capture_screen()
        .map(|s| (s.width, s.height))
        .unwrap_or((0, 0));
    let ax_node_count = platform::read_ax_tree(None, 40)
        .map(|nodes| nodes.len())
        .unwrap_or(0);
    let bridge_port = runtime().bridge_port.lock().ok().and_then(|p| *p);
    let ok = permissions.accessibility && permissions.screen_recording;
    let message = if ok {
        format!(
            "自检通过：{screen_width}×{screen_height}，前台「{front_name}」，读到 {ax_node_count} 个 AX 节点"
        )
    } else {
        "自检提示：请在系统设置中授予 Aogiri「辅助功能」与「屏幕录制」权限".to_string()
    };
    push_audit("cua_self_test", &front_name, &message, ok, None);
    Ok(CuaSelfTestResult {
        ok,
        permissions,
        screen_width,
        screen_height,
        frontmost_app: front_name,
        ax_node_count,
        bridge_port,
        message,
    })
}

#[tauri::command]
pub fn cua_approve(id: String, allow: bool) -> Result<(), String> {
    let rt = runtime();
    let mut slot = rt.waiter.lock().map_err(|_| "lock poisoned".to_string())?;
    if let Some(w) = slot.as_mut() {
        if w.id == id {
            w.decision = Some(allow);
            rt.waiter_cv.notify_all();
        }
    }
    Ok(())
}

#[tauri::command]
pub fn cua_pause(paused: bool) {
    runtime().paused.store(paused, Ordering::SeqCst);
    emit_event(json!({ "kind": "paused", "paused": paused }));
}

#[tauri::command]
pub fn cua_emergency_stop() {
    let rt = runtime();
    rt.aborted.store(true, Ordering::SeqCst);
    rt.paused.store(false, Ordering::SeqCst);
    rt.waiter_cv.notify_all();
    push_audit("cua_emergency_stop", "系统", "用户触发紧急接管停止", true, None);
    emit_event(json!({ "kind": "stopped" }));
}

#[cfg(test)]
mod tests {
    use super::*;

    fn enabled_cfg(mode: &str) -> CuaConfig {
        let mut c = CuaConfig::default();
        c.enabled = true;
        c.approval_mode = mode.to_string();
        c
    }

    #[test]
    fn denylist_blocks_sensitive_apps_even_if_allowlisted() {
        let mut cfg = enabled_cfg("allowlist");
        cfg.allowed_apps.push(AllowedApp {
            id: "1p".into(),
            name: "1Password".into(),
            bundle_id: "com.1password.1password".into(),
            enabled: true,
        });
        let dec = check_action_guard(
            &cfg,
            "cua_click",
            Some(("1Password", "com.1password.1password")),
            false,
            false,
            None,
        );
        assert!(matches!(dec, GuardDecision::Deny(_)));

        let ax_dec = check_action_guard(
            &cfg,
            "cua_ax_tree",
            Some(("Keychain Access", "com.apple.keychainaccess")),
            false,
            false,
            None,
        );
        assert!(matches!(ax_dec, GuardDecision::Deny(_)));
    }

    #[test]
    fn secure_input_blocks_typing_and_keys() {
        let cfg = enabled_cfg("allowlist");
        assert!(matches!(
            check_action_guard(&cfg, "cua_type", Some(("Safari", "com.apple.Safari")), true, false, None),
            GuardDecision::Deny(_)
        ));
        assert!(matches!(
            check_action_guard(&cfg, "cua_key", Some(("Safari", "com.apple.Safari")), true, false, None),
            GuardDecision::Deny(_)
        ));
        assert_eq!(
            check_action_guard(&cfg, "cua_screenshot", Some(("Safari", "com.apple.Safari")), true, false, None),
            GuardDecision::Allow
        );
    }

    #[test]
    fn observe_only_allows_reads_and_blocks_writes() {
        let cfg = enabled_cfg("observe-only");
        assert_eq!(
            check_action_guard(&cfg, "cua_screenshot", Some(("Finder", "com.apple.finder")), false, false, None),
            GuardDecision::Allow
        );
        assert!(matches!(
            check_action_guard(&cfg, "cua_click", Some(("Finder", "com.apple.finder")), false, false, None),
            GuardDecision::Deny(_)
        ));
    }

    #[test]
    fn allowlist_and_always_ask_modes_work() {
        let allow_cfg = enabled_cfg("allowlist");
        assert_eq!(
            check_action_guard(&allow_cfg, "cua_click", Some(("Google Chrome", "com.google.Chrome")), false, false, None),
            GuardDecision::Allow
        );
        assert!(matches!(
            check_action_guard(&allow_cfg, "cua_click", Some(("Terminal", "com.apple.Terminal")), false, false, None),
            GuardDecision::Deny(_)
        ));

        let ask_cfg = enabled_cfg("always-ask");
        assert_eq!(
            check_action_guard(&ask_cfg, "cua_click", Some(("Google Chrome", "com.google.Chrome")), false, false, None),
            GuardDecision::RequireApproval
        );
    }

    #[test]
    fn dangerous_shortcuts_and_emergency_abort_block() {
        let cfg = enabled_cfg("allowlist");
        let mods = vec!["cmd".to_string(), "option".to_string()];
        assert!(matches!(
            check_action_guard(&cfg, "cua_key", Some(("Finder", "com.apple.finder")), false, false, Some(("esc", &mods))),
            GuardDecision::Deny(_)
        ));
        assert!(matches!(
            check_action_guard(&cfg, "cua_screenshot", Some(("Finder", "com.apple.finder")), false, true, None),
            GuardDecision::Deny(_)
        ));
    }
}
