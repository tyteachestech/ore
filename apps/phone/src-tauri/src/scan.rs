use serde::Serialize;
use std::fs;
use std::os::unix::fs::MetadataExt;
use std::path::{Component, Path, PathBuf};
use std::time::UNIX_EPOCH;

/// What the phone loads: the text files, and a source's small picture as a data URL (as the snapshot did).
fn wanted(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    // Core needs the folder's identity for the first note lookup, before any sync.
    name == ".skill" || [".md", ".yaml", ".yml", ".json", ".jsonl", ".excalidraw", ".vtt"]
        .iter()
        .any(|e| lower.ends_with(e))
        || picture(&lower).is_some()
}

// A .name.icloud file does not tell us the type of the missing entry. Recognize
// Ore's folders by location, including Finder-renamed sources but not stray files.
fn library_folder(parent: &str, name: &str) -> bool {
    let year = |s: &str| s.len() == 4 && s.bytes().all(|b| b.is_ascii_digit());
    match parent {
        "" => matches!(name, "cards" | "reviews" | "sessions" | "items" | "skills" | "topics"),
        // skill-path.ts also follows a Finder rename inside up to three grouping folders.
        dir if dir == "skills" || dir.starts_with("skills/") => {
            dir.split('/').count() <= 4 && !name.starts_with('.') && !wanted(name)
                && !matches!(dir.rsplit('/').next(), Some("images" | "diagrams"))
        }
        "items" => year(name),
        _ => parent.strip_prefix("items/").is_some_and(year)
            && !name.starts_with('.') && Path::new(name).extension().is_none(),
    }
}

pub fn picture(name: &str) -> Option<&'static str> {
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
pub fn inside(root: &str, rel: &str) -> Result<PathBuf, String> {
    let mut path = PathBuf::from(root);
    if rel.is_empty() || !fs::symlink_metadata(&path).is_ok_and(|m| m.is_dir()) {
        return Err("Ore couldn’t open the library folder. Try again.".into());
    }
    for part in Path::new(rel).components() {
        let Component::Normal(name) = part else {
            return Err(format!("not a library path: {rel}"));
        };
        path.push(name);
        match fs::symlink_metadata(&path) {
            Ok(m) if m.file_type().is_symlink() => return Err(format!("A link blocked this file: {rel}")),
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => return Err(format!("{rel}: {e}")),
            _ => {}
        }
    }
    Ok(path)
}

/// The date for display and a separate identity for changes since the phone read the file.
pub fn stamp(p: &Path) -> Option<(f64, String)> {
    modified(&fs::symlink_metadata(p).ok()?)
}

fn modified(m: &fs::Metadata) -> Option<(f64, String)> {
    if !m.is_file() {
        return None;
    }
    // Sync and editors can preserve both size and mtime. The inode distinguishes a
    // replacement and the change time also catches edits to the original file.
    let time = m.modified().ok()?.duration_since(UNIX_EPOCH).ok()?;
    let id = format!("{}:{}:{}:{}:{}", time.as_nanos(), m.len(), m.ctime(), m.ctime_nsec(), m.ino());
    Some((time.as_millis() as f64, id))
}

#[derive(Default, Serialize)]
pub struct Scan {
    /// [path, mtime ms, stamp] for every file the phone loads.
    files: Vec<(String, f64, String)>,
    /// Files iCloud hasn't downloaded yet; each has been asked for.
    waiting: Vec<String>,
    /// Every other file (a source's audio, PDF, images): listed, so the core sees it, but not read.
    other: Vec<String>,
    /// A file or subtree that could not be checked. Its absence is never evidence of deletion.
    blocked: Vec<String>,
    /// Which blocked entries were folders, even if their owner renamed them.
    #[serde(rename = "blockedDirs")]
    blocked_dirs: Vec<String>,
    /// A Mac-created library has this one alias, never opened or sent as a file.
    #[serde(rename = "agentLink")]
    agent_link: bool,
}

impl Scan {
    fn block_dir(&mut self, rel: &str) {
        self.blocked.push(rel.to_owned());
        self.blocked_dirs.push(rel.to_owned());
    }
}

pub fn scan(root: &Path, local: bool, download: fn(&Path)) -> Scan {
    let mut out = Scan::default();
    // Asks iCloud for the folder itself too, so new files the Mac added come down.
    if !local {
        download(root);
    }
    walk(root, "", &mut out, local, download);
    out
}

fn walk(dir: &Path, rel: &str, out: &mut Scan, local: bool, download: fn(&Path)) {
    if !fs::symlink_metadata(dir).is_ok_and(|m| m.is_dir()) {
        out.block_dir(rel);
        return;
    }
    let Ok(entries) = fs::read_dir(dir) else {
        out.block_dir(rel);
        return;
    };
    for entry in entries {
        let Some((name, entry)) = entry.ok().and_then(|e| Some((e.file_name().into_string().ok()?, e))) else {
            out.block_dir(rel);
            continue;
        };
        // Match sync/client.ts and sync/folder.ts. Other dot files belong to the library.
        if (rel.is_empty() && matches!(name.to_ascii_lowercase().as_str(), ".index" | ".ore" | ".git"))
            || name.eq_ignore_ascii_case(".DS_Store")
            || (name.starts_with('.') && name.ends_with(".tmp"))
        {
            continue;
        }
        let relative = |n: &str| if rel.is_empty() { n.to_string() } else { format!("{rel}/{n}") };
        let r = relative(&name);
        let e = entry.path();
        let Ok(meta) = fs::symlink_metadata(&e) else {
            if entry.file_type().is_ok_and(|kind| kind.is_dir()) {
                out.block_dir(&r);
            } else {
                out.blocked.push(r);
            }
            continue;
        };
        if meta.is_dir() {
            walk(&e, &r, out, local, download);
        } else if !meta.is_file() {
            if r == "CLAUDE.md" && meta.is_symlink() {
                out.agent_link = fs::read_link(&e).is_ok_and(|target| target.as_os_str() == "AGENTS.md");
            }
            out.blocked.push(r);
        } else if let Some(real) = name
            .strip_prefix('.')
            .and_then(|s| s.strip_suffix(".icloud"))
        {
            if matches!(real, "" | "." | "..") || real.contains('\\') {
                continue;
            }
            let path = dir.join(real);
            let Err(error) = fs::symlink_metadata(&path) else { continue };
            let request = !local && error.kind() == std::io::ErrorKind::NotFound;
            if library_folder(rel, real) {
                // The phone must guard descendants too, including a log it hasn't seen yet.
                out.block_dir(&relative(real));
                if request {
                    download(&path);
                }
            } else if !request {
                out.blocked.push(relative(real));
            } else if wanted(real) {
                download(&path);
                out.waiting.push(relative(real));
            }
        } else if wanted(&name) {
            if let Some((ms, s)) = modified(&meta) {
                out.files.push((r, ms, s));
            } else {
                out.blocked.push(r);
            }
        } else {
            out.other.push(r);
        }
    }
}

/// Stage beside the destination, on the same volume. If replacement fails, let the
/// phone retry the pending write. Opening the previous copy for writing can truncate it.
pub fn land(p: &Path, bytes: &[u8]) -> std::io::Result<()> {
    use std::io::Write;

    let dir = p.parent().ok_or(std::io::ErrorKind::InvalidInput)?;
    fs::create_dir_all(dir)?;
    let mut staged = tempfile::Builder::new().prefix(".ore-").suffix(".tmp").tempfile_in(dir)?;
    staged.write_all(bytes)?;
    staged.persist(p)?;
    Ok(())
}

/// One directory move publishes the attachment, assets and document together.
pub fn publish(root: &str, stage: &str, target: &str) -> Result<(), String> {
    let refused = "Ore couldn’t save this share. Check the inbox and try again.";
    let parts = target.split('/').collect::<Vec<_>>();
    let ["items", year, name] = parts.as_slice() else { return Err(refused.into()) };
    let valid = |s: &str| !s.is_empty() && s.bytes().all(|b| b.is_ascii_alphanumeric());
    if !stage.strip_prefix(".ore/share-").is_some_and(valid)
        || year.len() != 4 || !year.bytes().all(|b| b.is_ascii_digit())
        || !name.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-')
        || !name.rsplit_once('-').is_some_and(|(_, id)| id.len() == 26)
    {
        return Err(refused.into());
    }
    let from = inside(root, stage)?;
    let to = inside(root, target)?;
    if to.try_exists().map_err(|_| refused)? || !inside(root, &format!("{stage}/doc.md"))?.is_file() {
        return Err(refused.into());
    }
    fs::create_dir_all(to.parent().ok_or(refused)?).map_err(|_| refused)?;
    fs::rename(from, to).map_err(|_| refused.into())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::os::unix::fs::symlink;

    fn offline(_: &Path) {
        panic!("local library asked for an iCloud download");
    }

    #[test]
    // F-new-phone-file-replacement
    fn a_failed_replacement_keeps_the_saved_note_for_retry() {
        use std::os::unix::fs::PermissionsExt;
        let folder = tempfile::tempdir().unwrap();
        let dir = folder.path().join("skills/learning");
        let note = dir.join("notes.md");
        land(&note, b"first line").unwrap();
        // The file itself remains writable, but the folder cannot accept a replacement.
        fs::set_permissions(&dir, fs::Permissions::from_mode(0o555)).unwrap();
        let attempt = land(&note, b"changed");
        fs::set_permissions(&dir, fs::Permissions::from_mode(0o755)).unwrap();
        assert_eq!(fs::read(&note).unwrap(), b"first line");
        assert!(attempt.is_err());
        land(&note, b"changed").unwrap();
        assert_eq!(fs::read(&note).unwrap(), b"changed");
        assert_eq!(fs::read_dir(dir).unwrap().count(), 1);
    }

    #[test]
    fn a_share_publishes_whole_without_replacing_another_folder() {
        let folder = tempfile::tempdir().unwrap();
        let dir = folder.path();
        let root = dir.to_str().unwrap();
        let stage = ".ore/share-ab12cd";
        let dest = "items/2026/lesson-01M9X000000000000000000000";
        fs::create_dir_all(dir.join(stage)).unwrap();
        fs::write(dir.join(stage).join("source.md"), "original").unwrap();
        assert!(publish(root, stage, dest).is_err());
        assert!(!dir.join(dest).exists());
        fs::write(dir.join(stage).join("doc.md"), "lesson").unwrap();
        assert!(publish(root, stage, "notes/2026/name").is_err());
        assert!(publish(root, "inbox", dest).is_err());
        symlink(dir.join("outside"), dir.join("items")).unwrap();
        assert!(publish(root, stage, dest).is_err());
        fs::remove_file(dir.join("items")).unwrap();
        publish(root, stage, dest).unwrap();
        assert!(!dir.join(stage).exists());
        fs::create_dir_all(dir.join(stage)).unwrap();
        fs::write(dir.join(stage).join("doc.md"), "another").unwrap();
        assert!(publish(root, stage, dest).is_err());
        assert_eq!(fs::read_to_string(dir.join(dest).join("source.md")).unwrap(), "original");
        assert_eq!(fs::read_to_string(dir.join(dest).join("doc.md")).unwrap(), "lesson");
    }

    #[test]
    // F-new-phone-stamp
    fn a_replacement_with_the_same_size_and_date_changes_the_stamp() {
        let folder = tempfile::tempdir().unwrap();
        let root = folder.path();
        let path = root.join("notes.md");
        fs::write(&path, "one").unwrap();
        let when = fs::metadata(&path).unwrap().modified().unwrap();
        let original = stamp(&path).unwrap();
        let replacement = root.join(".note.tmp");
        fs::write(&replacement, "two").unwrap();
        fs::File::open(&replacement).unwrap().set_modified(when).unwrap();
        fs::rename(replacement, &path).unwrap();
        let current = stamp(&path).unwrap();
        assert_eq!(original.0, current.0);
        assert_ne!(original.1, current.1);
        assert_eq!(scan(root, true, offline).files[0].2, current.1);
        assert_eq!(stamp(&path).unwrap(), current);
    }

    #[test]
    fn the_marker_of_a_renamed_skill_is_read_with_its_notes_before_sync() {
        let folder = tempfile::tempdir().unwrap();
        let dir = folder.path().join("skills/Work/My course");
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join(".skill"), "learning\n").unwrap();
        fs::write(dir.join("notes.md"), "Saved before the rename").unwrap();
        let list = scan(folder.path(), true, offline);
        let mut paths: Vec<_> = list.files.iter().map(|f| f.0.as_str()).collect();
        paths.sort_unstable();
        assert_eq!(paths, ["skills/Work/My course/.skill", "skills/Work/My course/notes.md"]);
    }

    #[test]
    fn only_the_exact_agent_link_is_recognised_and_never_followed() {
        let folder = tempfile::tempdir().unwrap();
        let root = folder.path();
        fs::write(root.join("AGENTS.md"), "saved").unwrap();
        let link = root.join("CLAUDE.md");
        for (target, allowed) in [("AGENTS.md", true), ("../AGENTS.md", false), ("other", false)] {
            symlink(target, &link).unwrap();
            let result = serde_json::to_value(scan(root, true, offline)).unwrap();
            assert_eq!(result["blocked"], serde_json::json!(["CLAUDE.md"]));
            assert_eq!(result["agentLink"].as_bool().unwrap_or(false), allowed);
            assert!(inside(root.to_str().unwrap(), "CLAUDE.md").is_err());
            fs::remove_file(&link).unwrap();
        }
        fs::create_dir(root.join("items")).unwrap();
        symlink("AGENTS.md", root.join("items/CLAUDE.md")).unwrap();
        let result = serde_json::to_value(scan(root, true, offline)).unwrap();
        assert!(!result["agentLink"].as_bool().unwrap_or(false));
    }

    #[test]
    // F-new-phone-scan-hidden
    fn hidden_library_files_are_listed_and_links_never_followed() {
        let folder = tempfile::tempdir().unwrap();
        let root = folder.path();
        for name in [
            ".hidden/notes.md",
            ".gitignore",
            ".git/config",
            ".index/cache.md",
            ".ore/session",
            ".DS_Store",
            ".file.tmp",
            "items/.git/local.md",
        ] {
            let path = root.join(name);
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::write(path, "saved").unwrap();
        }
        let outside = tempfile::tempdir().unwrap();
        fs::write(outside.path().join("notes.md"), "outside").unwrap();
        symlink(outside.path(), root.join("linked")).unwrap();
        symlink(outside.path().join("notes.md"), root.join("file.md")).unwrap();
        let list = scan(root, true, offline);
        let mut paths: Vec<_> = list.files.iter().map(|f| f.0.as_str()).collect();
        paths.sort_unstable();
        assert_eq!(paths, [".hidden/notes.md", "items/.git/local.md"]);
        assert_eq!(list.other, [".gitignore"]);
        assert!(list.blocked.contains(&"linked".to_string()));
        assert!(list.blocked.contains(&"file.md".to_string()));
        assert!(inside(root.to_str().unwrap(), "linked/notes.md").is_err());
        assert!(inside(root.to_str().unwrap(), "file.md").is_err());
    }

    #[test]
    // F-new-phone-scan-topics
    fn offloaded_folders_stay_blocked_until_the_next_complete_scan() {
        // F-new-phone-folder-placeholders: the metadata file itself is a regular file.
        static REQUESTS: std::sync::Mutex<Vec<PathBuf>> = std::sync::Mutex::new(Vec::new());
        let folder = tempfile::tempdir().unwrap();
        let root = folder.path();
        let dirs = ["cards", "items/2025", "items/2026/My Essays", "reviews", "sessions", "topics"];
        fs::create_dir_all(root.join("items/2026")).unwrap();
        let marker = |rel: &str| {
            let path = root.join(rel);
            path.with_file_name(format!(".{}.icloud", path.file_name().unwrap().to_str().unwrap()))
        };
        for rel in dirs {
            fs::write(marker(rel), "").unwrap();
        }
        for rel in ["items/2026/memo.txt", "items/2026/.stray.txt.icloud", "items/2026/....icloud", ".items.icloud"] {
            fs::write(root.join(rel), "").unwrap();
        }
        symlink("missing", root.join("items/2026/linked")).unwrap();
        fs::write(marker("items/2026/linked"), "").unwrap();
        for local in [false, true] {
            let mut list = scan(root, local, if local { offline } else {
                |path| REQUESTS.lock().unwrap().push(path.to_owned())
            });
            list.blocked_dirs.sort();
            assert_eq!(list.blocked_dirs, dirs);
            assert!(dirs.iter().all(|dir| list.blocked.iter().any(|p| p == dir)));
            assert_eq!(list.other, ["items/2026/memo.txt"]);
            assert!(list.waiting.is_empty());
        }
        let mut requested = std::mem::take(&mut *REQUESTS.lock().unwrap());
        requested.sort();
        let expected = std::iter::once(root.to_owned()).chain(dirs.map(|dir| root.join(dir))).collect::<Vec<_>>();
        assert_eq!(requested, expected);
        for (dir, name) in dirs.into_iter().zip(["one.md", "saved/doc.md", "doc.md", "2026-01.mac.jsonl", "2026-01.mac.jsonl", "spacing.md"]) {
            fs::remove_file(marker(dir)).unwrap();
            land(&root.join(dir).join(name), b"saved").unwrap();
        }
        for local in [false, true] {
            let list = scan(root, local, if local { offline } else { |_| {} });
            assert!(list.blocked_dirs.is_empty());
            assert_eq!(list.files.len(), dirs.len());
        }
    }

    #[test]
    // F-new-phone-skill-note-folder, F-new-phone-scan-moved-note
    fn a_skill_note_folder_in_icloud_is_requested_and_blocked_until_readable() {
        static REQUESTS: std::sync::Mutex<Vec<PathBuf>> = std::sync::Mutex::new(Vec::new());
        for dir in ["skills", "skills/learning", "skills/Work/My course", "skills/Work/Language/Spring/My course"] {
            let folder = tempfile::tempdir().unwrap();
            let root = folder.path();
            let path = root.join(dir);
            let marker = path.with_file_name(format!(".{}.icloud", path.file_name().unwrap().to_str().unwrap()));
            fs::create_dir_all(marker.parent().unwrap()).unwrap();
            fs::write(&marker, "").unwrap();
            let list = scan(root, false, |p| REQUESTS.lock().unwrap().push(p.to_owned()));
            assert_eq!(list.blocked_dirs, [dir]);
            assert_eq!(std::mem::take(&mut *REQUESTS.lock().unwrap()), [root.to_owned(), path]);
            fs::remove_file(marker).unwrap();
            let note = if dir == "skills" { "skills/learning/notes.md".to_owned() } else { format!("{dir}/notes.md") };
            land(&root.join(&note), b"Prior note").unwrap();
            let next = scan(root, false, |_| {});
            assert!(next.blocked.is_empty());
            assert_eq!(next.files[0].0, note);
        }
    }

    #[test]
    // F-new-phone-blocked-renamed-folder
    fn a_blocked_renamed_folder_keeps_its_directory_type() {
        let root = tempfile::tempdir().unwrap();
        let dir = "items/2026/My Essays";
        let file = "items/2026/memo.txt";
        fs::create_dir_all(root.path().join("items/2026")).unwrap();
        symlink("missing", root.path().join(file)).unwrap();
        let mut list = scan(root.path(), true, offline);
        // The parent saw a directory, but it vanished before the child listing.
        walk(&root.path().join(dir), dir, &mut list, true, offline);
        let result = serde_json::to_value(list).unwrap();
        assert_eq!(result["blocked"], serde_json::json!([file, dir]));
        assert_eq!(result["blockedDirs"], serde_json::json!([dir]));
    }

    #[test]
    fn incomplete_folder_and_failed_stamp_are_distinct_from_a_real_deletion() {
        let folder = tempfile::tempdir().unwrap();
        let root = folder.path();
        let mut list = Scan::default();
        // A directory disappeared between the parent listing and opening it.
        walk(&root.join("items"), "items", &mut list, true, offline);
        assert_eq!(list.blocked, ["items"]);
        // A stamp cannot be represented by the phone, even though the entry is visible.
        let path = root.join("notes.md");
        let f = fs::File::create(&path).unwrap();
        f.set_modified(UNIX_EPOCH - std::time::Duration::from_secs(2)).unwrap();
        fs::write(root.join("ready.md"), "readable").unwrap();
        let listed = scan(root, true, offline);
        assert_eq!(listed.blocked, ["notes.md"]);
        assert_eq!(listed.files[0].0, "ready.md");
        fs::remove_file(path).unwrap();
        let current = scan(root, true, offline);
        assert!(current.blocked.is_empty());
        assert_eq!(current.files.len(), 1);
    }
}
