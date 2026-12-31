//! Loopback HTTP RPC bridge (hosted inside signed Aogiri.app so macOS TCC
//! permissions belong to one binary) and headless stdio MCP server
//! (`Aogiri --cua-mcp`) exposing 9 standard `cua_*` tools.

use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

#[derive(Clone, Debug, Serialize, Deserialize)]
struct BridgeInfo {
    port: u16,
    token: String,
    pid: u32,
}

fn bridge_info_path() -> Option<PathBuf> {
    Some(super::lynshen_dir()?.join("cua-bridge.json"))
}

fn random_hex(bytes: usize) -> Result<String, String> {
    let mut buf = vec![0u8; bytes];
    getrandom::getrandom(&mut buf).map_err(|e| e.to_string())?;
    Ok(buf.iter().map(|b| format!("{b:02x}")).collect())
}

/// Constant-time byte comparison for bearer token verification.
pub fn ct_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    let mut diff = 0u8;
    for (x, y) in a.iter().zip(b.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

fn write_bridge_info(info: &BridgeInfo) -> Result<(), String> {
    let path = bridge_info_path().ok_or_else(|| "no home directory".to_string())?;
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let data = serde_json::to_string_pretty(info).map_err(|e| e.to_string())?;
    std::fs::write(&path, data).map_err(|e| e.to_string())?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o600));
    }
    Ok(())
}

pub fn remove_bridge_file() {
    if let Some(path) = bridge_info_path() {
        let _ = std::fs::remove_file(path);
    }
}

fn bridge_state() -> &'static Mutex<Option<BridgeInfo>> {
    static STATE: OnceLock<Mutex<Option<BridgeInfo>>> = OnceLock::new();
    STATE.get_or_init(|| Mutex::new(None))
}

/// Starts the loopback JSON-RPC bridge once per app process.
pub fn ensure_bridge_running() -> Result<u16, String> {
    let mut slot = bridge_state().lock().map_err(|_| "lock poisoned".to_string())?;
    if let Some(existing) = slot.as_ref() {
        return Ok(existing.port);
    }
    let listener = TcpListener::bind("127.0.0.1:0").map_err(|e| e.to_string())?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    let token = random_hex(24)?;
    let info = BridgeInfo {
        port,
        token: token.clone(),
        pid: std::process::id(),
    };
    write_bridge_info(&info)?;
    super::set_bridge_port(Some(port));
    *slot = Some(info);

    std::thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            let expected = token.clone();
            std::thread::spawn(move || {
                let _ = handle_http(stream, &expected);
            });
        }
    });
    Ok(port)
}

fn write_http_json(stream: &mut TcpStream, status: &str, body: &Value) -> std::io::Result<()> {
    let payload = body.to_string();
    let resp = format!(
        "HTTP/1.1 {status}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{payload}",
        payload.len()
    );
    stream.write_all(resp.as_bytes())
}

fn handle_http(mut stream: TcpStream, expected_token: &str) -> std::io::Result<()> {
    let mut reader = BufReader::new(stream.try_clone()?);
    let mut request_line = String::new();
    reader.read_line(&mut request_line)?;
    if !request_line.starts_with("POST /rpc ") {
        return write_http_json(&mut stream, "404 Not Found", &json!({ "error": "not found" }));
    }

    let mut content_length = 0usize;
    let mut auth_header = String::new();
    loop {
        let mut line = String::new();
        let n = reader.read_line(&mut line)?;
        if n == 0 || line == "\r\n" || line == "\n" {
            break;
        }
        if let Some((k, v)) = line.split_once(':') {
            let key = k.trim().to_ascii_lowercase();
            let val = v.trim();
            if key == "content-length" {
                content_length = val.parse::<usize>().unwrap_or(0);
            } else if key == "authorization" {
                auth_header = val.to_string();
            }
        }
    }

    let expected_header = format!("Bearer {expected_token}");
    if !ct_eq(auth_header.as_bytes(), expected_header.as_bytes()) {
        return write_http_json(
            &mut stream,
            "401 Unauthorized",
            &json!({ "error": "unauthorized" }),
        );
    }
    if content_length > 4 * 1024 * 1024 {
        return write_http_json(
            &mut stream,
            "413 Payload Too Large",
            &json!({ "error": "payload too large" }),
        );
    }
    let mut body = vec![0u8; content_length];
    reader.read_exact(&mut body)?;

    let parsed: Value = match serde_json::from_slice(&body) {
        Ok(v) => v,
        Err(e) => {
            return write_http_json(
                &mut stream,
                "400 Bad Request",
                &json!({ "error": format!("invalid json: {e}") }),
            );
        }
    };
    let method = parsed.get("method").and_then(Value::as_str).unwrap_or("");
    let params = parsed.get("params").cloned().unwrap_or_else(|| json!({}));

    match super::execute_tool(method, &params) {
        Ok(result) => write_http_json(&mut stream, "200 OK", &json!({ "ok": true, "result": result })),
        Err(err) => write_http_json(&mut stream, "200 OK", &json!({ "ok": false, "error": err })),
    }
}

/// Complete MCP tool definitions for `aogiri-cua` (9 tools).
pub fn mcp_tools() -> Vec<Value> {
    vec![
        json!({
            "name": "cua_list_apps",
            "description": "List running desktop applications with name, bundle_id, pid, and frontmost state.",
            "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false }
        }),
        json!({
            "name": "cua_screenshot",
            "description": "Capture a silent PNG screenshot of the main display. Prefer cua_ax_tree first when inspecting standard desktop UI; use screenshots for visual verification or canvas apps.",
            "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false }
        }),
        json!({
            "name": "cua_ax_tree",
            "description": "Read a bounded accessibility (AX) element tree of the frontmost or named app. Faster and more token-efficient than blind coordinate clicking.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "app": { "type": "string", "description": "Optional target app name" },
                    "maxNodes": { "type": "integer", "minimum": 1, "maximum": 200, "default": 100 }
                }
            }
        }),
        json!({
            "name": "cua_focus_app",
            "description": "Bring a running allowlisted desktop application to the foreground. For browsers, prefer CDP/DevTools MCP when available.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "app": { "type": "string", "description": "Application name or bundle ID" }
                },
                "required": ["app"]
            }
        }),
        json!({
            "name": "cua_click",
            "description": "Click screen coordinates (x, y) inside the frontmost allowlisted app.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "x": { "type": "number" },
                    "y": { "type": "number" },
                    "button": { "type": "string", "enum": ["left", "right", "middle"], "default": "left" },
                    "clicks": { "type": "integer", "minimum": 1, "maximum": 3, "default": 1 }
                },
                "required": ["x", "y"]
            }
        }),
        json!({
            "name": "cua_type",
            "description": "Type Unicode text into the focused input control. Automatically blocked when system secure input (password fields) is active.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "text": { "type": "string" }
                },
                "required": ["text"]
            }
        }),
        json!({
            "name": "cua_key",
            "description": "Press a key with optional modifiers (cmd, shift, alt, ctrl) inside the frontmost allowlisted app.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "key": { "type": "string" },
                    "modifiers": { "type": "array", "items": { "type": "string" } }
                },
                "required": ["key"]
            }
        }),
        json!({
            "name": "cua_scroll",
            "description": "Scroll at coordinates (x, y) by pixel delta (dx, dy).",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "x": { "type": "number" },
                    "y": { "type": "number" },
                    "dx": { "type": "integer", "default": 0 },
                    "dy": { "type": "integer" }
                },
                "required": ["x", "y", "dy"]
            }
        }),
        json!({
            "name": "cua_wait_for_user",
            "description": "Pause automation and show the Manual Takeover prompt so the user can complete a sensitive step (e.g. login, 2FA, payment) before resuming.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "reason": { "type": "string", "description": "Short explanation shown in the takeover HUD" }
                },
                "required": ["reason"]
            }
        }),
    ]
}

fn call_bridge(tool: &str, args: &Value) -> Result<Value, String> {
    let path = bridge_info_path().ok_or_else(|| "cannot locate ~/.lynshen/cua-bridge.json".to_string())?;
    let raw = std::fs::read_to_string(&path)
        .map_err(|_| "Aogiri Computer Use 未启动，请先打开 Aogiri 并在 设置 → 插件与 MCP 中开启 Computer Use。".to_string())?;
    let info: BridgeInfo = serde_json::from_str(&raw).map_err(|e| format!("invalid bridge metadata: {e}"))?;
    let url = format!("http://127.0.0.1:{}/rpc", info.port);
    let resp = ureq::post(&url)
        .set("Authorization", &format!("Bearer {}", info.token))
        .set("Content-Type", "application/json")
        .send_json(json!({ "method": tool, "params": args }))
        .map_err(|e| format!("failed to reach Aogiri Computer Use bridge: {e}"))?;
    let body: Value = resp.into_json().map_err(|e| format!("invalid bridge response: {e}"))?;
    if body.get("ok").and_then(Value::as_bool) == Some(true) {
        Ok(body.get("result").cloned().unwrap_or_else(|| json!({})))
    } else {
        Err(body
            .get("error")
            .and_then(Value::as_str)
            .unwrap_or("computer use call failed")
            .to_string())
    }
}

/// Handles one JSON-RPC 2.0 MCP request line. Returns `None` for notifications.
pub fn handle_mcp_request(req: &Value) -> Option<Value> {
    let id = req.get("id")?.clone();
    let method = req.get("method").and_then(Value::as_str).unwrap_or("");
    let params = req.get("params").cloned().unwrap_or_else(|| json!({}));

    let resp = match method {
        "initialize" => json!({
            "jsonrpc": "2.0",
            "id": id,
            "result": {
                "protocolVersion": "2024-11-05",
                "capabilities": { "tools": {} },
                "serverInfo": {
                    "name": "aogiri-cua",
                    "version": env!("CARGO_PKG_VERSION")
                }
            }
        }),
        "ping" => json!({
            "jsonrpc": "2.0",
            "id": id,
            "result": {}
        }),
        "tools/list" => json!({
            "jsonrpc": "2.0",
            "id": id,
            "result": { "tools": mcp_tools() }
        }),
        "tools/call" => {
            let name = params.get("name").and_then(Value::as_str).unwrap_or("");
            let args = params.get("arguments").cloned().unwrap_or_else(|| json!({}));
            match call_bridge(name, &args) {
                Ok(res) => {
                    let content = if name == "cua_screenshot" {
                        let data = res.get("base64Png").and_then(Value::as_str).unwrap_or("");
                        let mime = res.get("mime").and_then(Value::as_str).unwrap_or("image/png");
                        let w = res.get("width").and_then(Value::as_u64).unwrap_or(0);
                        let h = res.get("height").and_then(Value::as_u64).unwrap_or(0);
                        json!([
                            { "type": "image", "data": data, "mimeType": mime },
                            { "type": "text", "text": format!("Captured screenshot ({w}x{h})") }
                        ])
                    } else {
                        json!([{ "type": "text", "text": serde_json::to_string_pretty(&res).unwrap_or_else(|_| res.to_string()) }])
                    };
                    json!({
                        "jsonrpc": "2.0",
                        "id": id,
                        "result": { "content": content, "isError": false }
                    })
                }
                Err(err) => json!({
                    "jsonrpc": "2.0",
                    "id": id,
                    "result": {
                        "content": [{ "type": "text", "text": err }],
                        "isError": true
                    }
                }),
            }
        }
        _ => json!({
            "jsonrpc": "2.0",
            "id": id,
            "error": {
                "code": -32601,
                "message": format!("Method not found: {method}")
            }
        }),
    };
    Some(resp)
}

/// Runs headless newline-delimited JSON-RPC 2.0 MCP server on stdin/stdout.
pub fn run_stdio_mcp() {
    let stdin = std::io::stdin();
    let stdout = std::io::stdout();
    let mut out = stdout.lock();
    for line in stdin.lock().lines() {
        let Ok(line) = line else { break };
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        let Ok(req) = serde_json::from_str::<Value>(trimmed) else {
            continue;
        };
        if let Some(resp) = handle_mcp_request(&req) {
            if writeln!(out, "{resp}").is_err() || out.flush().is_err() {
                break;
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mcp_initialize_and_ping() {
        let init = handle_mcp_request(&json!({
            "jsonrpc": "2.0",
            "id": 1,
            "method": "initialize",
            "params": {}
        }))
        .unwrap();
        assert_eq!(init["result"]["protocolVersion"], "2024-11-05");
        assert_eq!(init["result"]["serverInfo"]["name"], "aogiri-cua");

        let ping = handle_mcp_request(&json!({ "jsonrpc": "2.0", "id": 2, "method": "ping" })).unwrap();
        assert_eq!(ping["result"], json!({}));

        let notif = handle_mcp_request(&json!({ "jsonrpc": "2.0", "method": "notifications/initialized" }));
        assert!(notif.is_none());
    }

    #[test]
    fn mcp_tools_list_exposes_nine_tools() {
        let resp = handle_mcp_request(&json!({
            "jsonrpc": "2.0",
            "id": 3,
            "method": "tools/list"
        }))
        .unwrap();
        let tools = resp["result"]["tools"].as_array().unwrap();
        assert_eq!(tools.len(), 9);
        let names: Vec<&str> = tools.iter().filter_map(|t| t["name"].as_str()).collect();
        for expected in [
            "cua_list_apps",
            "cua_screenshot",
            "cua_ax_tree",
            "cua_focus_app",
            "cua_click",
            "cua_type",
            "cua_key",
            "cua_scroll",
            "cua_wait_for_user",
        ] {
            assert!(names.contains(&expected), "missing tool {expected}");
        }
    }

    #[test]
    fn mcp_unknown_method_returns_32601() {
        let resp = handle_mcp_request(&json!({
            "jsonrpc": "2.0",
            "id": 9,
            "method": "does/not/exist"
        }))
        .unwrap();
        assert_eq!(resp["error"]["code"], -32601);
    }

    #[test]
    fn constant_time_compare_works() {
        assert!(ct_eq(b"secret-token-123", b"secret-token-123"));
        assert!(!ct_eq(b"secret-token-123", b"secret-token-124"));
        assert!(!ct_eq(b"short", b"longer"));
    }
}
