// Ore Cloud on the Mac (D404): signing in with Apple's page in his browser, and the session it gives. The app listens on
// a port of its own on 127.0.0.1, opens Ore Cloud's /auth/apple/web in the browser with that port and the SHA-256 of a
// secret it keeps; after Apple, Ore Cloud sends the browser back to that port with a one-time code, which the app
// trades with the secret for the session (packages/cloud/src/web.ts). The session is kept in a file only he can
// read, never in the web view: the shell makes every call that needs it. Not the Keychain: the app is signed ad hoc
// on each install (auto-update), and the Keychain would ask him for his password after every update.

use std::fs;
use std::io::{BufRead, BufReader, Write};
use std::net::TcpListener;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, Instant};
use tauri::AppHandle;
use tauri_plugin_opener::OpenerExt;

const CLOUD: &str = "https://api.getore.app";
/// How long a sign-in waits for him in the browser.
const WAIT: Duration = Duration::from_secs(300);
/// A newer press of Sign in ends the older one's wait.
static TRY: AtomicU64 = AtomicU64::new(0);

fn file() -> PathBuf {
    crate::home().join("Library/Application Support/com.tylerpoelking.ore/cloud-session")
}

fn session() -> Option<String> {
    fs::read_to_string(file()).ok().map(|s| s.trim().to_string()).filter(|s| !s.is_empty())
}

fn keep(value: &str) -> bool {
    let path = file();
    if value.is_empty() {
        return fs::remove_file(&path).is_ok() || !path.exists();
    }
    use std::os::unix::fs::OpenOptionsExt;
    let _ = fs::create_dir_all(path.parent().unwrap());
    let _ = fs::remove_file(&path);
    fs::OpenOptions::new().write(true).create_new(true).mode(0o600).open(&path).and_then(|mut f| f.write_all(value.as_bytes())).is_ok()
}

fn call(method: &str, path: &str, body: Option<serde_json::Value>, session: Option<&str>) -> Result<(u16, serde_json::Value), String> {
    // macOS's own TLS and trust store (native-tls), not ureq's bundled roots: their licence isn't one D120 names.
    let tls = native_tls::TlsConnector::new().map_err(|e| e.to_string())?;
    let agent = ureq::AgentBuilder::new().tls_connector(std::sync::Arc::new(tls)).timeout(Duration::from_secs(30)).build();
    let mut req = agent.request(method, &format!("{CLOUD}{path}"));
    if let Some(s) = session {
        req = req.set("authorization", &format!("Bearer {s}"));
    }
    let sent = match body {
        Some(b) => req.send_json(b),
        None => req.call(),
    };
    let res = match sent {
        Ok(r) => r,
        Err(ureq::Error::Status(_, r)) => r,
        Err(_) => return Err("Can’t reach Ore Cloud. Check your connection and try again.".into()),
    };
    let status = res.status();
    Ok((status, res.into_json().unwrap_or(serde_json::Value::Null)))
}

fn said(status: u16, v: &serde_json::Value) -> String {
    v.get("error").or_else(|| v.get("refused")).and_then(|e| e.as_str()).map(str::to_string).unwrap_or_else(|| format!("Ore Cloud answered {status}. Try again in a minute."))
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

/// A page for the browser tab once Apple is done: he goes back to Ore.
fn answer(stream: &mut std::net::TcpStream, words: &str) {
    let body = format!("<!doctype html><meta charset=utf-8><title>Ore</title><body style=\"font:16px -apple-system,sans-serif;background:#121212;color:#eee;display:grid;place-items:center;min-height:90vh;margin:0\"><p>{words}</p>");
    let _ = write!(stream, "HTTP/1.1 200 OK\r\ncontent-type: text/html; charset=utf-8\r\ncontent-length: {}\r\ncache-control: no-store\r\nconnection: close\r\n\r\n{body}", body.len());
}

const CLOSED: &str = "Ore Cloud isn’t open to new accounts yet.";
const UNFINISHED: &str = "Apple’s sign-in didn’t finish. Try again.";

/// What came back to the port: the code, Err with why when the sign-in failed, None when he took too long or pressed again.
fn wait_for_code(listener: &TcpListener, mine: u64) -> Option<Result<String, &'static str>> {
    let until = Instant::now() + WAIT;
    listener.set_nonblocking(true).ok()?;
    while Instant::now() < until && TRY.load(Ordering::SeqCst) == mine {
        match listener.accept() {
            Ok((mut stream, _)) => {
                let _ = stream.set_nonblocking(false);
                let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
                let mut line = String::new();
                let _ = BufReader::new(&stream).read_line(&mut line);
                // "GET /done?code=… HTTP/1.1"
                let target = line.split_whitespace().nth(1).unwrap_or("");
                if target.starts_with("/failed") {
                    // Sign-ups are closed and he has no account (packages/cloud/src/web.ts).
                    let closed = target.ends_with("?why=closed");
                    answer(&mut stream, if closed { CLOSED } else { "Sign-in didn’t finish. Go back to Ore and try again." });
                    return Some(Err(if closed { CLOSED } else { UNFINISHED }));
                }
                if let Some(code) = target.strip_prefix("/done?code=").filter(|c| c.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') && !c.is_empty()) {
                    answer(&mut stream, "Signed in. You can close this tab and go back to Ore.");
                    return Some(Ok(code.to_string()));
                }
                // Anything else (a favicon) is not the answer.
                let _ = write!(stream, "HTTP/1.1 404 Not Found\r\ncontent-length: 0\r\nconnection: close\r\n\r\n");
            }
            Err(_) => std::thread::sleep(Duration::from_millis(200)),
        }
    }
    None
}

#[tauri::command]
pub fn cloud_signed_in() -> bool {
    session().is_some()
}

/// Signs in through Apple's page in his browser. False when he didn't finish (took over five minutes, or pressed
/// Cancel); Err with what went wrong in plain words.
#[tauri::command]
pub async fn cloud_sign_in(app: AppHandle) -> Result<bool, String> {
    let mine = TRY.fetch_add(1, Ordering::SeqCst) + 1;
    tauri::async_runtime::spawn_blocking(move || {
        let mut secret = [0u8; 32];
        fs::File::open("/dev/urandom").and_then(|mut f| std::io::Read::read_exact(&mut f, &mut secret)).map_err(|e| e.to_string())?;
        let verifier = hex(&secret);
        let challenge = {
            use sha2::Digest;
            hex(&sha2::Sha256::digest(verifier.as_bytes()))
        };
        let listener = TcpListener::bind("127.0.0.1:0").map_err(|_| "Couldn’t start the sign-in. Try again.".to_string())?;
        let port = listener.local_addr().map_err(|e| e.to_string())?.port();
        app.opener().open_url(format!("{CLOUD}/auth/apple/web?challenge={challenge}&port={port}"), None::<&str>).map_err(|_| "Couldn’t open your browser. Try again.".to_string())?;
        let code = match wait_for_code(&listener, mine) {
            None => return Ok(false),
            Some(Err(why)) => return Err(why.into()),
            Some(Ok(code)) => code,
        };
        let (status, v) = call("POST", "/auth/exchange", Some(serde_json::json!({ "code": code, "verifier": verifier })), None)?;
        let s = v.get("session").and_then(|s| s.as_str()).ok_or_else(|| said(status, &v))?;
        if !keep(s) {
            return Err("Couldn’t keep the sign-in on this Mac. Try again.".into());
        }
        Ok(true)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Stops waiting for the browser: the sign-in in progress answers false.
#[tauri::command]
pub fn cloud_cancel() {
    TRY.fetch_add(1, Ordering::SeqCst);
}

/// Signs out: Ore Cloud ends the session, and this Mac forgets it (also when the server can't be reached).
#[tauri::command]
pub async fn cloud_sign_out() -> bool {
    tauri::async_runtime::spawn_blocking(|| {
        if let Some(s) = session() {
            let _ = call("DELETE", "/session", None, Some(&s));
        }
        keep("")
    })
    .await
    .unwrap_or(false)
}

/// Deletes his Ore Cloud account: everything the server keeps about him. Then this Mac forgets the session.
#[tauri::command]
pub async fn cloud_delete_account() -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(|| {
        let s = session().ok_or("Sign in first.")?;
        let (status, v) = call("DELETE", "/account", None, Some(&s))?;
        // An expired session deletes nothing: forget it and have him sign in again, so the account really goes.
        if status == 401 {
            keep("");
            return Err("Your sign-in expired. Sign in again, then delete your account.".into());
        }
        if status != 200 {
            return Err(said(status, &v));
        }
        keep("");
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?
}
