// The iPhone app is a web view: the core runs inside it (apps/desktop/src/phone/core.ts). This shell
// gives it this phone's local library, or the original iCloud Drive folder on an iCloud-only phone.
mod handoff;
use std::fs;
use std::path::{Component, Path, PathBuf};
use std::time::UNIX_EPOCH;

use base64::Engine;
use serde::Serialize;
use tauri::Manager;

/// What the phone loads: the text files, and a source's small picture as a data URL (as the snapshot did).
fn wanted(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    [".md", ".yaml", ".yml", ".json", ".jsonl", ".excalidraw", ".vtt"].iter().any(|e| lower.ends_with(e)) || picture(&lower).is_some()
}
fn picture(name: &str) -> Option<&'static str> {
    let (stem, ext) = name.rsplit_once('.')?;
    if stem != "thumbnail" && stem != "course-cover" {
        return None;
    }
    Some(match ext {
        "jpg" | "jpeg" => "jpeg",
        "png" => "png",
        "webp" => "webp",
        "gif" => "gif",
        _ => return None,
    })
}

/// A path the web view names inside the library, never outside it.
fn inside(root: &str, rel: &str) -> Result<PathBuf, String> {
    let p = Path::new(rel);
    if p.components().all(|c| matches!(c, Component::Normal(_))) {
        Ok(Path::new(root).join(p))
    } else {
        Err(format!("not a library path: {rel}"))
    }
}

/// "mtime:size", which tells the web view a file changed on the Mac since it last read it.
fn stamp(p: &Path) -> Option<(f64, String)> {
    let m = fs::metadata(p).ok()?;
    let ms = m.modified().ok()?.duration_since(UNIX_EPOCH).ok()?.as_millis() as f64;
    Some((ms, format!("{ms}:{}", m.len())))
}

#[derive(Serialize)]
struct Scan {
    /// [path, mtime ms, stamp] for every file the phone loads.
    files: Vec<(String, f64, String)>,
    /// Files iCloud hasn't downloaded yet; each has been asked for.
    waiting: Vec<String>,
    /// Every other file (a source's audio, PDF, images): listed, so the core sees it, but not read.
    other: Vec<String>,
}

#[derive(Serialize)]
struct Location {
    root: Option<String>,
    local: bool,
    syncing: bool,
}

// Share always targets the folder the app mounted. A command from the page can't redirect
// it to a path of its choosing, and two foreground notifications can't take one share twice.
type ActiveLibrary = std::sync::Mutex<Option<PathBuf>>;

/// Choose once for this launch, independently of whether Ore Sync can run. Never consult iCloud
/// for a local library, even when this phone can't open its folder.
#[tauri::command]
async fn library_dir(app: tauri::AppHandle, choice: Option<bool>) -> Result<Option<Location>, String> {
    let syncing = sync_key().is_some();
    let private = app.path().app_data_dir().map_err(|_| "Ore couldn’t open this iPhone’s storage.")?.join("library");
    let group = group().ok_or("Ore couldn’t open its shared folder. Unlock this iPhone and try again.")?;
    let mode = handoff::library(&group, &private, syncing)
        .map_err(|_| "Ore couldn’t tell which library to open. Unlock this iPhone and try again.")?;
    let local = match mode {
        handoff::Library::Local => true,
        handoff::Library::Cloud => false,
        handoff::Library::Choose => match choice {
            Some(local) => local,
            None => return Ok(None),
        },
    };
    let dir = if local {
        Some(private)
    } else {
        container().map(|d| d.join("Documents"))
    };
    if mode == handoff::Library::Choose {
        // Never commit an unavailable choice over a working library.
        if !local && !dir.as_ref().is_some_and(|d| d.join("skills.yaml").is_file() || d.join(".skills.yaml.icloud").is_file()) {
            return Err("No library in iCloud Drive. Check iCloud and try again.".into());
        }
        handoff::choose(&group, local).map_err(|_| "Ore couldn’t save your choice. Try again.")?;
    }
    let root = dir.and_then(|dir| {
        fs::create_dir_all(&dir).ok()?;
        let _ = app.asset_protocol_scope().allow_directory(&dir, true);
        Some(dir.to_string_lossy().into_owned())
    });
    *app.state::<ActiveLibrary>().lock().map_err(|_| "Restart Ore to open this library.")? = root.as_ref().map(PathBuf::from);
    Ok(Some(Location { root, local, syncing }))
}

#[tauri::command]
async fn library_scan(root: String, local: bool) -> Scan {
    let mut out = Scan { files: vec![], waiting: vec![], other: vec![] };
    // Asks iCloud for the folder itself too, so new files the Mac added come down.
    if !local {
        download(Path::new(&root));
    }
    walk(Path::new(&root), "", &mut out, local);
    out
}

fn walk(dir: &Path, rel: &str, out: &mut Scan, local: bool) {
    let Ok(entries) = fs::read_dir(dir) else { return };
    for e in entries.flatten() {
        let name = e.file_name().to_string_lossy().into_owned();
        let path = e.path();
        let is_dir = e.file_type().map(|t| t.is_dir()).unwrap_or(false);
        // A file iCloud hasn't downloaded shows as ".<name>.icloud": ask for it.
        if !local && !is_dir && name.starts_with('.') && name.ends_with(".icloud") {
            let real = &name[1..name.len() - ".icloud".len()];
            if wanted(real) {
                download(&dir.join(real));
                out.waiting.push(if rel.is_empty() { real.to_string() } else { format!("{rel}/{real}") });
            }
            continue;
        }
        // Dot folders are per device (.index, .ore, .git: the Mac keeps them out of iCloud).
        if name.starts_with('.') {
            continue;
        }
        let r = if rel.is_empty() { name.clone() } else { format!("{rel}/{name}") };
        if is_dir {
            walk(&path, &r, out, local);
        } else if wanted(&name) {
            if let Some((ms, s)) = stamp(&path) {
                out.files.push((r, ms, s));
            }
        } else {
            out.other.push(r);
        }
    }
}

/// Each file's text (a picture as a data URL), or None if it went away.
#[tauri::command]
async fn library_read(root: String, paths: Vec<String>) -> Vec<Option<String>> {
    paths
        .iter()
        .map(|rel| {
            let p = inside(&root, rel).ok()?;
            let name = p.file_name()?.to_string_lossy().to_ascii_lowercase();
            match picture(&name) {
                Some(kind) => Some(format!("data:image/{kind};base64,{}", base64::engine::general_purpose::STANDARD.encode(fs::read(&p).ok()?))),
                None => fs::read_to_string(&p).ok(),
            }
        })
        .collect()
}

/// A write lands whole: written beside the app, then moved in (straight in when the move can't be made).
fn land(p: &Path, bytes: &[u8]) -> std::io::Result<()> {
    if let Some(d) = p.parent() {
        fs::create_dir_all(d)?;
    }
    let tmp = std::env::temp_dir().join(format!("ore-{}", std::process::id()));
    if fs::write(&tmp, bytes).and_then(|_| fs::rename(&tmp, p)).is_err() {
        fs::write(p, bytes)?;
    }
    Ok(())
}

/// A header's value as the web view percent-encoded it (a header holds ASCII only; a path need not be).
fn unpercent(s: &str) -> Option<String> {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' {
            out.push(u8::from_str_radix(s.get(i + 1..i + 3)?, 16).ok()?);
            i += 3;
        } else {
            out.push(b[i]);
            i += 1;
        }
    }
    String::from_utf8(out).ok()
}

/// One binary file (a source's audio, PDF or picture) written from the request's raw bytes, its place in
/// the `x-root` and `x-path` headers: as text in `library_apply` an hour's audio cost several times its size.
/// Returns its new stamp, as `library_apply` does.
#[tauri::command]
async fn library_write(request: tauri::ipc::Request<'_>) -> Result<(String, f64, String), String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else { return Err("no bytes came with that write".into()) };
    let header = |k: &str| request.headers().get(k).and_then(|v| v.to_str().ok()).and_then(unpercent).ok_or(format!("library_write: no {k}"));
    let (root, rel) = (header("x-root")?, header("x-path")?);
    let p = inside(&root, &rel)?;
    land(&p, bytes).map_err(|e| format!("{rel}: {e}"))?;
    let (ms, s) = stamp(&p).ok_or(format!("{rel}: written, but can’t be read back"))?;
    Ok((rel, ms, s))
}

/// Writes (text, or base64 for a picture) and deletes (None; a folder goes whole) in order; returns
/// each written file's new stamp. A write lands whole: written beside the app, then moved in.
#[tauri::command]
async fn library_apply(root: String, ops: Vec<(String, Option<String>, bool)>) -> Result<Vec<(String, f64, String)>, String> {
    let mut stamps = vec![];
    for (rel, text, b64) in ops {
        let p = inside(&root, &rel)?;
        let fail = |e: std::io::Error| format!("{rel}: {e}");
        match text {
            Some(t) => {
                let bytes = if b64 { base64::engine::general_purpose::STANDARD.decode(t).map_err(|e| format!("{rel}: {e}"))? } else { t.into_bytes() };
                land(&p, &bytes).map_err(fail)?;
                if let Some((ms, s)) = stamp(&p) {
                    stamps.push((rel, ms, s));
                }
            }
            None => {
                let gone = if p.is_dir() { fs::remove_dir_all(&p) } else { fs::remove_file(&p) };
                match gone {
                    Err(e) if e.kind() != std::io::ErrorKind::NotFound => return Err(fail(e)),
                    _ => {}
                }
                // A folder emptied by the delete goes too (a source's folder), as on the Mac.
                let mut d = p.parent();
                while let Some(dir) = d {
                    if dir == Path::new(&root) || fs::remove_dir(dir).is_err() {
                        break;
                    }
                    d = dir.parent();
                }
            }
        }
    }
    Ok(stamps)
}

#[derive(Serialize)]
struct Fetched {
    status: u16,
    url: String,
    headers: Vec<(String, String)>,
}

/// Fetches another site for an import, as the Mac's fetch would: redirects followed, the final URL and
/// every status (a 404 too) handed back. The answer is raw bytes, never base64 text (an hour's podcast
/// as text cost the web view eleven times its size): four bytes of length, that much JSON (`Fetched`),
/// then the body.
#[tauri::command]
async fn http_fetch(url: String, method: Option<String>, headers: Vec<(String, String)>) -> Result<tauri::ipc::Response, String> {
    tauri::async_runtime::spawn_blocking(move || {
        // A connect limit and a quiet-line limit, not one for the whole download: an hour's podcast is 60 to
        // 100 MB, which a slow line takes minutes over while still moving.
        let agent = ureq::AgentBuilder::new().timeout_connect(std::time::Duration::from_secs(20)).timeout_read(std::time::Duration::from_secs(60)).build();
        let mut req = agent.request(method.as_deref().unwrap_or("GET"), &url);
        for (k, v) in &headers {
            req = req.set(k, v);
        }
        let res = match req.call() {
            Ok(r) => r,
            Err(ureq::Error::Status(_, r)) => r,
            Err(e) => return Err(e.to_string()),
        };
        let status = res.status();
        let final_url = res.get_url().to_string();
        let headers = res.headers_names().into_iter().filter_map(|n| res.header(&n).map(|v| (n.clone(), v.to_string()))).collect();
        let of = res.header("content-length").and_then(|v| v.parse::<f64>().ok()).unwrap_or(0.0);
        let head = serde_json::to_vec(&Fetched { status, url: final_url, headers }).map_err(|e| e.to_string())?;
        let mut out = (head.len() as u32).to_be_bytes().to_vec();
        out.extend_from_slice(&head);
        // Read in pieces, so a long download (an episode's audio) says how far it is, every megabyte.
        let mut reader = std::io::Read::take(res.into_reader(), 200 << 20);
        let mut buf = vec![0u8; 256 << 10];
        let (mut got, mut told) = (0usize, 0usize);
        loop {
            let n = std::io::Read::read(&mut reader, &mut buf).map_err(|e| e.to_string())?;
            if n == 0 {
                break;
            }
            out.extend_from_slice(&buf[..n]);
            got += n;
            if of > 0.0 && got - told >= 1 << 20 {
                told = got;
                // With its address: the app follows one download, not whichever is largest at the moment.
                if let Some(app) = APP.get() {
                    use tauri::Emitter;
                    let _ = app.emit("download-progress", (url.clone(), got as f64, of));
                }
            }
        }
        Ok(tauri::ipc::Response::new(out))
    })
    .await
    .map_err(|e| e.to_string())?
}

/// The app, for the progress of a long wait: set once at start.
static APP: std::sync::OnceLock<tauri::AppHandle> = std::sync::OnceLock::new();

/// How far a long wait is, to the web view as an event: `hear-progress` in seconds of audio, as [done, of]
/// (`download-progress` is [url, bytes, of], from `http_fetch`). The app shows it where the source will be
/// (Filling.tsx).
fn progress(event: &str, done: f64, of: f64) {
    use tauri::Emitter;
    if let Some(app) = APP.get() {
        let _ = app.emit(event, (done, of));
    }
}

/// Whether this iPhone hears speech itself (apps/phone/ios/Hear.swift): iOS 26 with Apple's speech model.
#[tauri::command]
fn can_transcribe() -> bool {
    #[cfg(target_os = "ios")]
    return unsafe { ore_can_transcribe() };
    #[cfg(not(target_os = "ios"))]
    false
}

/// Audio (the raw request body, its kind in `x-ext`, a language in `x-language`) to WebVTT with Apple's
/// on-device speech, or why not in the phone's words. Written to a temporary file for AVAudioFile.
#[tauri::command]
async fn transcribe(request: tauri::ipc::Request<'_>) -> Result<String, String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else { return Err("No audio came with that.".into()) };
    let header = |k: &str| request.headers().get(k).and_then(|v| v.to_str().ok()).map(str::to_string);
    let ext = header("x-ext").filter(|e| e.chars().all(|c| c.is_ascii_alphanumeric()) && !e.is_empty()).unwrap_or_else(|| "m4a".into());
    let language = header("x-language").unwrap_or_default();
    // Its own file per call: two episodes heard at once must not share one.
    static NEXT: std::sync::atomic::AtomicU32 = std::sync::atomic::AtomicU32::new(0);
    let n = NEXT.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
    let path = std::env::temp_dir().join(format!("ore-hear-{}-{n}.{ext}", std::process::id()));
    fs::write(&path, bytes).map_err(|_| "Couldn’t save the audio to hear it.".to_string())?;
    let run = path.clone();
    let out = tauri::async_runtime::spawn_blocking(move || hear(&run, &language)).await;
    let _ = fs::remove_file(&path);
    out.map_err(|e| e.to_string())?
}

/// What the iPhone's shake and three-finger swipe would undo and redo (apps/phone/ios/Undo.swift), named as the
/// history's steps are, and whether focus is in a field (its own typing undo goes first there). F161.
#[tauri::command]
fn undo_state(undo: Option<String>, redo: Option<String>, field: bool) {
    #[cfg(target_os = "ios")]
    {
        let c = |s: Option<String>| s.and_then(|s| std::ffi::CString::new(s.replace('\0', "")).ok());
        let (u, r) = (c(undo), c(redo));
        let ptr = |s: &Option<std::ffi::CString>| s.as_ref().map_or(std::ptr::null(), |s| s.as_ptr());
        unsafe { ore_undo_state(ptr(&u), ptr(&r), field) };
    }
    #[cfg(not(target_os = "ios"))]
    let _ = (undo, redo, field);
}

/// Whether the iPhone is in Dark mode, for the reading page's Auto (apps/phone/ios/Appearance.swift); the web view
/// can't tell, as the window is held dark.
#[tauri::command]
fn system_dark() -> bool {
    #[cfg(target_os = "ios")]
    return unsafe { ore_system_dark() };
    #[cfg(not(target_os = "ios"))]
    true
}

/// Whether Bold Text is on in the iPhone's Accessibility settings (Appearance.swift, F409).
#[tauri::command]
fn bold_text() -> bool {
    #[cfg(target_os = "ios")]
    return unsafe { ore_bold_text() };
    #[cfg(not(target_os = "ios"))]
    false
}

/// A light reading page is showing: the status bar's text turns dark over it (Appearance.swift).
#[tauri::command]
fn light_bars(light: bool) {
    #[cfg(target_os = "ios")]
    unsafe { ore_light_bars(light) };
    #[cfg(not(target_os = "ios"))]
    let _ = light;
}

#[cfg(target_os = "ios")]
extern "C" {
    fn ore_system_dark() -> bool;
    fn ore_light_bars(light: bool);
    fn ore_bold_text() -> bool;
    fn ore_undo_state(undo: *const std::ffi::c_char, redo: *const std::ffi::c_char, field: bool);
    fn ore_pick_sources(photos: bool, types: *const std::ffi::c_char, into: *const std::ffi::c_char, ok: *mut bool) -> *mut std::ffi::c_char;
    fn ore_can_transcribe() -> bool;
    fn ore_transcribe(path: *const std::ffi::c_char, language: *const std::ffi::c_char, ok: *mut bool, progress: Option<extern "C" fn(f64, f64)>) -> *mut std::ffi::c_char;
    fn ore_apple_sign_in(nonce: *const std::ffi::c_char, ok: *mut bool) -> *mut std::ffi::c_char;
    fn ore_keychain_get(account: *const std::ffi::c_char) -> *mut std::ffi::c_char;
    fn ore_keychain_set(account: *const std::ffi::c_char, value: *const std::ffi::c_char) -> bool;
    fn ore_push_install();
    fn ore_push_start();
    fn ore_push_token() -> *mut std::ffi::c_char;
    fn free(p: *mut std::ffi::c_void);
}

/// Called by Hear.swift as it goes: seconds of audio heard, of how many.
#[cfg(target_os = "ios")]
extern "C" fn heard(done: f64, of: f64) {
    progress("hear-progress", done, of);
}

#[cfg(target_os = "ios")]
fn hear(path: &Path, language: &str) -> Result<String, String> {
    let path = std::ffi::CString::new(path.to_string_lossy().as_bytes()).map_err(|e| e.to_string())?;
    let language = std::ffi::CString::new(language).map_err(|e| e.to_string())?;
    let mut ok = false;
    let out = unsafe { ore_transcribe(path.as_ptr(), language.as_ptr(), &mut ok, Some(heard)) };
    if out.is_null() {
        return Err("Couldn’t hear that audio.".into());
    }
    let text = unsafe { std::ffi::CStr::from_ptr(out) }.to_string_lossy().into_owned();
    unsafe { free(out.cast()) };
    if ok { Ok(text) } else { Err(text) }
}
#[cfg(not(target_os = "ios"))]
fn hear(_: &Path, _: &str) -> Result<String, String> {
    Err("Hearing speech needs an iPhone with iOS 26.".into())
}

/// Ore Cloud (packages/cloud), where the phone signs in.
const CLOUD: &str = "https://api.getore.app";

/// Ore Cloud's session, kept in this iPhone's Keychain (SignIn.swift), never in the web view: the shell makes
/// every call that needs it, so no script in the page can read it.
#[cfg(target_os = "ios")]
fn session() -> Option<String> {
    let out = unsafe { ore_keychain_get(c"cloud-session".as_ptr()) };
    if out.is_null() {
        return None;
    }
    let text = unsafe { std::ffi::CStr::from_ptr(out) }.to_string_lossy().into_owned();
    unsafe { free(out.cast()) };
    Some(text).filter(|t| !t.is_empty())
}
#[cfg(not(target_os = "ios"))]
fn session() -> Option<String> {
    None
}

/// Keeps the session in the Keychain; "" deletes it. Whether it was kept.
#[cfg(target_os = "ios")]
fn keep_session(value: &str) -> bool {
    let Ok(value) = std::ffi::CString::new(value) else { return false };
    unsafe { ore_keychain_set(c"cloud-session".as_ptr(), value.as_ptr()) }
}
#[cfg(not(target_os = "ios"))]
fn keep_session(_: &str) -> bool {
    false
}

/// A call to Ore Cloud: its status and JSON, or why it couldn't be reached, in the phone's words.
fn cloud(method: &str, path: &str, body: Option<serde_json::Value>, session: Option<&str>) -> Result<(u16, serde_json::Value), String> {
    let agent = ureq::AgentBuilder::new().timeout(std::time::Duration::from_secs(30)).build();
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

/// What Ore Cloud said went wrong, or a plain line for its status.
fn said(status: u16, v: &serde_json::Value) -> String {
    v.get("error").or_else(|| v.get("refused")).and_then(|e| e.as_str()).map(str::to_string).unwrap_or_else(|| format!("Ore Cloud answered {status}. Try again in a minute."))
}

/// Whether this iPhone is signed in to Ore Cloud (a session is kept; the server still checks it on each call).
#[tauri::command]
fn cloud_signed_in() -> bool {
    session().is_some()
}

/// Signs in with Apple: a nonce from Ore Cloud, Apple's sheet (SignIn.swift) with its hash, then Apple's token
/// and the nonce back to Ore Cloud for a session, kept in the Keychain. False when he closed Apple's sheet.
#[tauri::command]
async fn cloud_sign_in() -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let (status, v) = cloud("POST", "/auth/nonce", None, None)?;
        let nonce = v.get("nonce").and_then(|n| n.as_str()).ok_or_else(|| said(status, &v))?.to_string();
        let Some(token) = apple(&nonce)? else { return Ok(false) };
        let (status, v) = cloud("POST", "/auth/apple", Some(serde_json::json!({ "identityToken": token, "nonce": nonce })), None)?;
        let s = v.get("session").and_then(|s| s.as_str()).ok_or_else(|| said(status, &v))?;
        if !keep_session(s) {
            return Err("Couldn’t keep the sign-in on this iPhone. Try again.".into());
        }
        Ok(true)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Signs out: Ore Cloud ends the session, and this iPhone forgets it (also when the server can't be reached).
#[tauri::command]
async fn cloud_sign_out() -> bool {
    tauri::async_runtime::spawn_blocking(|| {
        if let Some(s) = session() {
            let _ = cloud("DELETE", "/session", None, Some(&s));
        }
        keep_session("")
    })
    .await
    .unwrap_or(false)
}

/// Deletes his Ore Cloud account: everything the server keeps about him. Then this iPhone forgets the session.
#[tauri::command]
async fn cloud_delete_account() -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(|| {
        let s = session().ok_or("Sign in first.")?;
        let (status, v) = cloud("DELETE", "/account", None, Some(&s))?;
        // An expired session deletes nothing: forget it and have him sign in again, so the account really goes.
        if status == 401 {
            keep_session("");
            return Err("Your sign-in expired. Sign in again, then delete your account.".into());
        }
        if status != 200 {
            return Err(said(status, &v));
        }
        keep_session("");
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Ore Sync's library key (docs/design/ore-sync.md), in this iPhone's Keychain beside the session, as the recovery code
/// he entered from the Mac. The page needs it to seal and open files (WebCrypto); the server never sees it.
#[cfg(target_os = "ios")]
fn keychain(account: &std::ffi::CStr) -> Option<String> {
    let out = unsafe { ore_keychain_get(account.as_ptr()) };
    if out.is_null() {
        return None;
    }
    let text = unsafe { std::ffi::CStr::from_ptr(out) }.to_string_lossy().into_owned();
    unsafe { free(out.cast()) };
    Some(text).filter(|t| !t.is_empty())
}
#[cfg(not(target_os = "ios"))]
fn keychain(_: &std::ffi::CStr) -> Option<String> {
    None
}

/// This iPhone's push token for Ore Sync's silent push (Push.swift), once iOS has given it. The first ask (the page
/// does, under Ore Sync) also asks iOS for one; asking again changes nothing.
#[tauri::command]
fn push_token() -> Option<String> {
    #[cfg(target_os = "ios")]
    {
        unsafe { ore_push_start() };
        let out = unsafe { ore_push_token() };
        if out.is_null() {
            return None;
        }
        let text = unsafe { std::ffi::CStr::from_ptr(out) }.to_string_lossy().into_owned();
        unsafe { free(out.cast()) };
        Some(text).filter(|t| !t.is_empty())
    }
    #[cfg(not(target_os = "ios"))]
    None
}

#[tauri::command]
fn sync_key() -> Option<String> {
    keychain(c"sync-key")
}

/// Keeps the library key ("" forgets it: Ore Sync off). Whether it was kept.
#[tauri::command]
fn sync_set_key(code: String) -> bool {
    #[cfg(target_os = "ios")]
    {
        let Ok(value) = std::ffi::CString::new(code) else { return false };
        let save = || unsafe { ore_keychain_set(c"sync-key".as_ptr(), value.as_ptr()) };
        if value.as_bytes().is_empty() {
            save()
        } else {
            group().is_some_and(|g| handoff::join(&g, save))
        }
    }
    #[cfg(not(target_os = "ios"))]
    {
        let _ = code;
        false
    }
}

/// One call to Ore Sync's routes (/sync/...) with the Keychain's session, which the page never sees: the method and
/// path in headers, a sealed file as the raw body. Answers the status in two bytes, then the body.
#[tauri::command]
async fn sync_call(request: tauri::ipc::Request<'_>) -> Result<tauri::ipc::Response, String> {
    let header = |k: &str| request.headers().get(k).and_then(|v| v.to_str().ok()).and_then(unpercent).ok_or(format!("sync_call: no {k}"));
    let (method, path) = (header("x-method")?, header("x-path")?);
    if !path.starts_with("/sync/") {
        return Err("sync_call only reaches Ore Sync".into());
    }
    let body = match request.body() {
        tauri::ipc::InvokeBody::Raw(b) if !b.is_empty() => Some(b.clone()),
        _ => None,
    };
    tauri::async_runtime::spawn_blocking(move || {
        let s = session().ok_or("Sign in to Ore Cloud to sync (Settings › Ore Cloud).")?;
        // A whole call has 140 s: a read that trickles on never holds the sync (the page gives up at 150 s).
        let agent = ureq::AgentBuilder::new().timeout_connect(std::time::Duration::from_secs(20)).timeout(std::time::Duration::from_secs(140)).build();
        let req = agent.request(&method, &format!("{CLOUD}{path}")).set("authorization", &format!("Bearer {s}"));
        let sent = match body {
            Some(b) => req.set("content-type", "application/octet-stream").send_bytes(&b),
            None => req.call(),
        };
        let res = match sent {
            Ok(r) => r,
            Err(ureq::Error::Status(_, r)) => r,
            Err(_) => return Err("Can’t reach Ore Cloud. Check your connection.".to_string()),
        };
        let status = res.status();
        let mut out = status.to_be_bytes().to_vec();
        std::io::Read::read_to_end(&mut std::io::Read::take(res.into_reader(), 101 << 20), &mut out).map_err(|e| e.to_string())?;
        Ok(tauri::ipc::Response::new(out))
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Apple's sign-in sheet with the nonce (SignIn.swift hashes it): Apple's identity token, None when he closed it.
#[cfg(target_os = "ios")]
fn apple(nonce: &str) -> Result<Option<String>, String> {
    let nonce = std::ffi::CString::new(nonce).map_err(|e| e.to_string())?;
    let mut ok = false;
    let out = unsafe { ore_apple_sign_in(nonce.as_ptr(), &mut ok) };
    if out.is_null() {
        return Err("Apple’s sign-in didn’t work. Try again.".into());
    }
    let text = unsafe { std::ffi::CStr::from_ptr(out) }.to_string_lossy().into_owned();
    unsafe { free(out.cast()) };
    match (ok, text.is_empty()) {
        (true, _) => Ok(Some(text)),
        (false, true) => Ok(None),
        (false, false) => Err(text),
    }
}
#[cfg(not(target_os = "ios"))]
fn apple(_: &str) -> Result<Option<String>, String> {
    Err("Sign in with Apple needs the iPhone app.".into())
}

/// Files and Photos each open directly. Pick.swift copies only the chosen files, numbered in selection
/// order. The web view gets a handle, never a path. Closing it removes the copies, even after a refusal.
struct Selection {
    _folder: tempfile::TempDir,
    paths: Vec<Option<PathBuf>>,
}
impl tauri::Resource for Selection {}

#[derive(Serialize, serde::Deserialize)]
struct Picked {
    name: String,
    #[serde(skip_deserializing)]
    size: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<String>,
}

#[tauri::command]
async fn pick_sources(webview: tauri::Webview, photos: bool, types: Vec<String>) -> Result<Option<(u32, Vec<Picked>)>, String> {
    #[cfg(not(target_os = "ios"))]
    {
        let _ = (webview, photos, types);
        Err("Choose a file in the iPhone app.".into())
    }
    #[cfg(target_os = "ios")]
    tauri::async_runtime::spawn_blocking(move || {
        let selection = tempfile::tempdir().map_err(|e| e.to_string())?;
        let into = std::ffi::CString::new(selection.path().to_string_lossy().as_bytes()).map_err(|e| e.to_string())?;
        let types = std::ffi::CString::new(types.join(",")).map_err(|e| e.to_string())?;
        let mut ok = false;
        let out = unsafe { ore_pick_sources(photos, types.as_ptr(), into.as_ptr(), &mut ok) };
        if out.is_null() {
            return Err("Couldn’t open the picker. Try again.".into());
        }
        let text = unsafe { std::ffi::CStr::from_ptr(out) }.to_string_lossy().into_owned();
        unsafe { free(out.cast()) };
        if !ok {
            return Err(text);
        }
        let mut files: Vec<Picked> = serde_json::from_str(&text).map_err(|_| "Couldn’t read the selection. Try again.")?;
        if files.is_empty() {
            return Ok(None);
        }
        // Preserve the picker's indexes through a refusal. Lend only files we actually checked.
        let mut paths = Vec::with_capacity(files.len());
        for (index, file) in files.iter_mut().enumerate() {
            let path = selection.path().join(index.to_string());
            if file.name.is_empty() || file.name == "." || file.name == ".." || file.name.contains(['/', '\\', '\0']) {
                file.name = format!("File {}", index + 1);
                file.error = Some("Choose an individual file in Files.".into());
            }
            if file.error.is_some() {
                paths.push(None);
                continue;
            }
            match path.symlink_metadata() {
                Ok(info) if info.is_file() => {
                    file.size = info.len();
                    paths.push(Some(path));
                }
                _ => {
                    file.error = Some("Couldn’t read the file. Choose it again.".into());
                    paths.push(None);
                }
            }
        }
        let rid = webview.resources_table().add(Selection { _folder: selection, paths });
        Ok(Some((rid, files)))
    })
    .await
    .map_err(|e| e.to_string())?
}

/// One at a time as raw bytes, so a recording doesn't have to pass through JSON or wait in memory
/// while the other files in the selection come in.
#[tauri::command]
async fn picked_bytes(webview: tauri::Webview, rid: u32, index: usize) -> Result<tauri::ipc::Response, String> {
    let selection = webview.resources_table().get::<Selection>(rid).map_err(|_| "Choose that file again.")?;
    let path = selection.paths.get(index).and_then(Option::as_ref).ok_or("Choose that file again.")?;
    let bytes = fs::read(path).map_err(|_| "Couldn’t read the file. Choose it again.")?;
    Ok(tauri::ipc::Response::new(bytes))
}

/// Links the Share Extension (apps/phone/share) left in the App Group move into the library's inbox
/// (D223), where the app shows them. Returns how many came in.
#[tauri::command]
async fn share_inbox(app: tauri::AppHandle) -> usize {
    let Some(from) = group().map(|g| g.join("inbox")) else { return 0 };
    let active = app.state::<ActiveLibrary>();
    let Ok(root) = active.lock() else { return 0 };
    let Some(root) = root.as_ref() else { return 0 };
    handoff::deliver(&from, &root.join("inbox"))
}

/// One file's bytes as base64: a file the share sheet saved to the inbox, read when the phone imports it.
#[tauri::command]
async fn library_bytes(root: String, path: String) -> Option<String> {
    Some(base64::engine::general_purpose::STANDARD.encode(fs::read(inside(&root, &path).ok()?).ok()?))
}

/// His skills, as JSON, for the share card's chips: the extension can't read the library itself.
#[tauri::command]
async fn share_skills(json: String) -> bool {
    let Some(dir) = group() else { return false };
    fs::create_dir_all(&dir).is_ok() && fs::write(dir.join("skills.json"), json).is_ok()
}

/// The inbox item the share card's Open asked for (apps/phone/share writes its id to `open` in the App Group
/// before bringing the app forward): read once, then gone. One left over a minute ago is from an Open that
/// never brought the app forward, and isn't followed on some later launch.
#[tauri::command]
async fn share_open() -> Option<String> {
    let at = group()?.join("open");
    let id = fs::read_to_string(&at).ok()?;
    let fresh = fs::metadata(&at).and_then(|m| m.modified()).ok().and_then(|t| t.elapsed().ok()).is_some_and(|d| d.as_secs() < 60);
    let _ = fs::remove_file(&at);
    if !fresh {
        return None;
    }
    let id = id.trim();
    (!id.is_empty() && id.chars().all(|c| c.is_ascii_alphanumeric())).then(|| id.to_string())
}

#[cfg(target_os = "ios")]
#[allow(unused_unsafe)]
fn group() -> Option<PathBuf> {
    use objc2_foundation::{NSFileManager, NSString};
    const GROUP: &str = "group.com.tylerpoelking.ore";
    match unsafe { NSFileManager::defaultManager().containerURLForSecurityApplicationGroupIdentifier(&NSString::from_str(GROUP)) } {
        Some(url) => Some(PathBuf::from(unsafe { url.path() }?.to_string())),
        // The Simulator's build drops the App Group entitlement: the Share Extension writes beside the containers.
        None if cfg!(target_abi = "sim") => Some(PathBuf::from(std::env::var_os("HOME")?).parent()?.parent()?.join("Shared/AppGroup").join(GROUP)),
        None => None,
    }
}
#[cfg(not(target_os = "ios"))]
fn group() -> Option<PathBuf> {
    None
}

#[cfg(target_os = "ios")]
#[allow(unused_unsafe)]
fn container() -> Option<PathBuf> {
    use objc2_foundation::NSFileManager;
    let Some(url) = (unsafe { NSFileManager::defaultManager().URLForUbiquityContainerIdentifier(None) }) else {
        // The Simulator has no iCloud: its library is the app's own Documents, which
        // `apps/phone/scripts/sim.ts` fills with a scratch library for testing.
        return if cfg!(target_abi = "sim") { std::env::var_os("HOME").map(PathBuf::from) } else { None };
    };
    Some(PathBuf::from(unsafe { url.path() }?.to_string()))
}
#[cfg(target_os = "ios")]
#[allow(unused_unsafe)]
fn download(p: &Path) {
    use objc2_foundation::{NSFileManager, NSString, NSURL};
    let url = unsafe { NSURL::fileURLWithPath(&NSString::from_str(&p.to_string_lossy())) };
    let _ = unsafe { NSFileManager::defaultManager().startDownloadingUbiquitousItemAtURL_error(&url) };
}
// `cargo check` on the Mac: no iCloud container there.
#[cfg(not(target_os = "ios"))]
fn container() -> Option<PathBuf> {
    None
}
#[cfg(not(target_os = "ios"))]
fn download(_: &Path) {}

// The YouTube embed refuses tauri://localhost as its embedder (error 153), so it sits in a relay page served
// on 127.0.0.1, as on the Mac (apps/desktop/src-tauri/src/main.rs, Video.tsx).
const PLAYER_HTML: &str = include_str!("../../../desktop/src-tauri/src/player.html");
static PLAYER_PORT: std::sync::OnceLock<Option<u16>> = std::sync::OnceLock::new();

#[tauri::command]
fn player_port() -> Option<u16> {
    *PLAYER_PORT.get_or_init(|| {
        use std::io::{Read, Write};
        let listener = std::net::TcpListener::bind("127.0.0.1:0").ok()?;
        let port = listener.local_addr().ok()?.port();
        std::thread::spawn(move || {
            for mut s in listener.incoming().flatten() {
                std::thread::spawn(move || {
                    let _ = s.set_read_timeout(Some(std::time::Duration::from_secs(5)));
                    let mut buf = [0u8; 4096];
                    let n = s.read(&mut buf).unwrap_or(0);
                    let req = String::from_utf8_lossy(&buf[..n]);
                    let ok = req.starts_with("GET /player?") || req.starts_with("GET /player ");
                    let (status, body) = if ok { ("200 OK", PLAYER_HTML) } else { ("404 Not Found", "") };
                    let _ = write!(s, "HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n{body}", body.len());
                });
            }
        });
        Some(port)
    })
}

/// iOS puts its own Previous / Next / Done bar over the keyboard of a web view, which stacks above the note's own
/// keyboard bar (KeyboardBar.tsx). WKContentView, the view that takes the keyboard, asks for that bar through
/// `inputAccessoryView`; answering nil drops it for every field in the app, as Notion's and Bear's editors have none.
#[cfg(target_os = "ios")]
fn hide_keyboard_accessory() {
    use objc2::runtime::{AnyClass, AnyObject, Imp, Sel};
    unsafe extern "C-unwind" fn none(_this: *mut AnyObject, _cmd: Sel) -> *mut AnyObject {
        std::ptr::null_mut()
    }
    let Some(cls) = AnyClass::get(c"WKContentView") else { return };
    unsafe {
        let imp: Imp = std::mem::transmute(none as unsafe extern "C-unwind" fn(*mut AnyObject, Sel) -> *mut AnyObject);
        objc2::ffi::class_replaceMethod(cls as *const AnyClass as *mut AnyClass, objc2::sel!(inputAccessoryView), imp, c"@@:".as_ptr());
    }
}
#[cfg(not(target_os = "ios"))]
fn hide_keyboard_accessory() {}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(ActiveLibrary::default())
        // Links and "Open original" open in Safari.
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .setup(|app| {
            let _ = APP.set(app.handle().clone());
            hide_keyboard_accessory();
            // Ready for Ore Sync's silent push before the page is (Push.swift): a wake may be what launched the app.
            #[cfg(target_os = "ios")]
            unsafe {
                ore_push_install()
            };
            // The ticks under a finger (D332): a web view can't make them, iOS's feedback generators do.
            #[cfg(mobile)]
            app.handle().plugin(tauri_plugin_haptics::init())?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![library_dir, library_scan, library_read, library_bytes, library_apply, library_write, pick_sources, picked_bytes, http_fetch, can_transcribe, transcribe, undo_state, system_dark, light_bars, bold_text, share_inbox, share_skills, share_open, player_port, cloud_signed_in, cloud_sign_in, cloud_sign_out, cloud_delete_account, sync_key, sync_set_key, sync_call, push_token])
        .run(tauri::generate_context!())
        .expect("error while running Ore");
}
