// The phone's library folder and what the share extension hands it; the extension reads the marker in the App Group.
use std::fs;
use std::io::{self, Read, Write};
use std::path::Path;

const MODE: &str = "library-mode";

fn remember(group: &Path, value: &str) -> io::Result<()> {
    fs::create_dir_all(group)?;
    let mut next = tempfile::NamedTempFile::new_in(group)?;
    next.write_all(value.as_bytes())?;
    next.persist(group.join(MODE))?;
    Ok(())
}

// The library is this phone's own folder (D435: iCloud retired). The marker tells the share extension so: a share goes
// to the App Group's inbox for the app to deliver, never to iCloud. An older phone's "icloud" or "joining" becomes "local".
pub fn library(group: &Path) -> io::Result<()> {
    match fs::read_to_string(group.join(MODE)) {
        Ok(s) if s == "local" => Ok(()),
        Err(e) if e.kind() != io::ErrorKind::NotFound => Err(e),
        _ => remember(group, "local"),
    }
}

fn folder(dir: &Path) -> bool {
    fs::symlink_metadata(dir).is_ok_and(|m| m.is_dir())
}

fn attachment(dir: &Path, name: &str) -> bool {
    folder(dir) && fs::symlink_metadata(dir.join(name)).is_ok_and(|m| m.is_file())
}

// Only needed on a retry with a copy on both sides. A shared book can be much larger than memory.
fn same_content(a: &Path, b: &Path) -> io::Result<bool> {
    let mut a = fs::File::open(a)?;
    let mut b = fs::File::open(b)?;
    let mut left = a.metadata()?.len();
    if left != b.metadata()?.len() {
        return Ok(false);
    }
    let (mut x, mut y) = ([0; 8192], [0; 8192]);
    while left > 0 {
        let n = left.min(x.len() as u64) as usize;
        a.read_exact(&mut x[..n])?;
        b.read_exact(&mut y[..n])?;
        if x[..n] != y[..n] {
            return Ok(false);
        }
        left -= n as u64;
    }
    Ok(true)
}

// The extension writes a descriptor atomically *after* copying the attachment. Until then
// even a folder that looks complete is still the extension's. Never follow a provider's link.
fn deliver_one(from: &Path, to: &Path, name: &str) -> bool {
    let file = name.strip_suffix(".file.json");
    let Some(id) = file.or_else(|| name.strip_suffix(".link.json")) else {
        return false;
    };
    if id.len() != 26 || !id.bytes().all(|c| c.is_ascii_alphanumeric()) {
        return false;
    }
    let source = from.join(name);
    if !fs::symlink_metadata(&source).is_ok_and(|m| m.is_file() && m.len() <= 64 * 1024) {
        return false;
    }
    let Ok(bytes) = fs::read(&source) else { return false };
    let Ok(item) = serde_json::from_slice::<serde_json::Value>(&bytes) else {
        return false;
    };
    let Some(url) = item["url"].as_str() else { return false };
    if item["id"] != id || item["device"] != "iphone" {
        return false;
    }
    let target = to.join(name);
    let duplicate = match fs::symlink_metadata(&target) {
        Ok(m) if m.is_file() && m.len() == bytes.len() as u64 && fs::read(&target).is_ok_and(|v| v == bytes) => true,
        Err(e) if e.kind() == io::ErrorKind::NotFound => false,
        _ => return false,
    };
    if file.is_some() {
        if url.is_empty() || url.starts_with('.') || url.contains(['/', '\\', ':', '\0']) || item["file"] != format!("{id}/{url}") {
            return false;
        }
        let src = from.join(id);
        let dst = to.join(id);
        if src.try_exists().unwrap_or(true) {
            if !attachment(&src, url) || fs::read_dir(&src).map_or(0, |d| d.count()) != 1 {
                return false;
            }
            if duplicate && attachment(&dst, url) {
                if same_content(&src.join(url), &dst.join(url)).unwrap_or(false) && fs::remove_file(&source).is_ok() {
                    let _ = fs::remove_file(src.join(url));
                    let _ = fs::remove_dir(src);
                }
                return false;
            }
            if fs::rename(&src, &dst).is_err() {
                return false;
            }
        }
        // A previous launch may already have moved the attachment.
        if !attachment(&dst, url) {
            return false;
        }
    } else {
        let Some((scheme, rest)) = url.split_once("://") else {
            return false;
        };
        if !item["file"].is_null()
            || rest.is_empty()
            || !(scheme.eq_ignore_ascii_case("https") || scheme.eq_ignore_ascii_case("http"))
        {
            return false;
        }
    }
    if duplicate {
        let _ = fs::remove_file(source);
        return false;
    }
    fs::rename(source, target).is_ok()
}

// The extension can publish to the App Group before the app has marked the library local (its first launch).
// An unreadable or older marker leaves that share in place until it has.
pub fn deliver_mounted(group: &Path, root: &Path) -> usize {
    if !fs::read_to_string(group.join(MODE)).is_ok_and(|mode| mode == "local") {
        return 0;
    }
    deliver(&group.join("inbox"), &root.join("inbox"))
}

fn deliver(from: &Path, to: &Path) -> usize {
    if !folder(from) || fs::create_dir_all(to).is_err() || !folder(to) {
        return 0;
    }
    let Ok(entries) = fs::read_dir(from) else { return 0 };
    entries
        .flatten()
        .filter(|e| deliver_one(from, to, &e.file_name().to_string_lossy()))
        .count()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    const ID: &str = "01J8BYDPVQPA6AT5GYD3E24CZT";

    fn shared_file(dir: &Path) {
        let json = json!({"id": ID, "url": "Lesson.pdf", "file": format!("{ID}/Lesson.pdf"),
            "device": "iphone", "added": "2026-12-15T18:00:00.000Z", "skills": ["writing"]});
        fs::write(dir.join(format!("{ID}.file.json")), json.to_string()).unwrap();
    }

    #[test]
    // F1658
    fn a_file_stays_with_share_until_the_extension_publishes_its_entry() {
        let app = tempfile::tempdir().unwrap();
        let from = app.path().join("group/inbox");
        let to = app.path().join("library/inbox");
        fs::create_dir_all(from.join(ID)).unwrap();
        let path = format!("{ID}/Lesson.pdf");
        fs::write(from.join(&path), [0, 255, 10]).unwrap();
        assert_eq!(deliver(&from, &to), 0);
        assert!(from.join(&path).exists());
        assert!(!to.join(&path).exists());
        shared_file(&from);
        assert_eq!(deliver(&from, &to), 1);
        assert_eq!(fs::read(to.join(&path)).unwrap(), [0, 255, 10]);
        assert!(to.join(format!("{ID}.file.json")).exists());
        assert_eq!(deliver(&from, &to), 0);
    }

    #[test]
    fn a_retry_after_an_interruption_only_publishes_a_complete_regular_file() {
        let app = tempfile::tempdir().unwrap();
        let from = app.path().join("group/inbox");
        let to = app.path().join("library/inbox");
        fs::create_dir_all(&from).unwrap();
        shared_file(&from);
        let entry = format!("{ID}.file.json");
        let path = format!("{ID}/Lesson.pdf");
        assert_eq!(deliver(&from, &to), 0);
        assert!(from.join(&entry).exists());
        assert!(!to.join(&entry).exists());
        // A provider's symlink must never appear in the selected library.
        fs::create_dir_all(from.join(ID)).unwrap();
        let other = app.path().join("other");
        fs::write(&other, "unrelated").unwrap();
        std::os::unix::fs::symlink(&other, from.join(&path)).unwrap();
        assert_eq!(deliver(&from, &to), 0);
        assert!(!to.join(&entry).exists());
        fs::remove_file(from.join(&path)).unwrap();
        fs::remove_dir(from.join(ID)).unwrap();
        // Simulate an app interrupted after the payload moved but before the entry was published.
        fs::create_dir_all(to.join(ID)).unwrap();
        fs::write(to.join(&path), "complete").unwrap();
        assert_eq!(deliver(&from, &to), 1);
        assert_eq!(fs::read_to_string(to.join(&path)).unwrap(), "complete");
        assert_eq!(fs::read_to_string(&other).unwrap(), "unrelated");
        assert_eq!(deliver(&from, &to), 0);
    }

    #[test]
    // F1670
    fn a_shared_link_accepts_the_same_web_schemes_as_the_extension() {
        let app = tempfile::tempdir().unwrap();
        let from = app.path().join("group/inbox");
        let to = app.path().join("library/inbox");
        fs::create_dir_all(&from).unwrap();
        let name = format!("{ID}.link.json");
        for url in ["file:///secret", "javascript:alert()", "HTTP://example.invalid/page"] {
            let item = json!({"id": ID, "url": url, "device": "iphone", "skills": [], "added": "2026-12-15T18:00:00.000Z"});
            fs::write(from.join(&name), item.to_string()).unwrap();
            assert_eq!(deliver(&from, &to), usize::from(url.starts_with("HTTP")));
        }
    }

    #[test]
    // F1659
    fn duplicate_links_are_acknowledged_once_without_replacing_another_entry() {
        let app = tempfile::tempdir().unwrap();
        let from = app.path().join("group/inbox");
        let to = app.path().join("library/inbox");
        fs::create_dir_all(&from).unwrap();
        let name = format!("{ID}.link.json");
        let link = json!({"id": ID, "url": "https://example.invalid/one", "device": "iphone",
            "added": "2026-12-15T18:00:00.000Z", "skills": ["writing"]})
        .to_string();
        fs::write(from.join(&name), &link).unwrap();
        assert_eq!(deliver(&from, &to), 1);
        fs::write(from.join(&name), &link).unwrap();
        assert_eq!(deliver(&from, &to), 0);
        assert!(!from.join(&name).exists());
        fs::write(from.join(&name), link.replace("/one", "/two")).unwrap();
        assert_eq!(deliver(&from, &to), 0);
        assert!(from.join(&name).exists());
        assert_eq!(fs::read_to_string(to.join(&name)).unwrap(), link);
    }

    #[test]
    fn a_duplicate_file_never_replays_and_different_bytes_are_retained_for_recovery() {
        let app = tempfile::tempdir().unwrap();
        let from = app.path().join("group/inbox");
        let to = app.path().join("library/inbox");
        let path = format!("{ID}/Lesson.pdf");
        let stage = |bytes| {
            fs::create_dir_all(from.join(ID)).unwrap();
            fs::write(from.join(&path), bytes).unwrap();
            shared_file(&from);
        };
        stage("original");
        assert_eq!(deliver(&from, &to), 1);
        stage("original");
        assert_eq!(deliver(&from, &to), 0);
        assert!(!from.join(&path).exists());
        assert!(!from.join(format!("{ID}.file.json")).exists());
        stage("new data");
        assert_eq!(deliver(&from, &to), 0);
        assert_eq!(fs::read_to_string(from.join(&path)).unwrap(), "new data");
        assert_eq!(fs::read_to_string(to.join(&path)).unwrap(), "original");
    }

    #[test]
    // F1655, F1667
    fn every_phone_opens_its_own_library_and_an_icloud_phone_is_marked_local() {
        for old in [None, Some("icloud"), Some("joining"), Some("local")] {
            let app = tempfile::tempdir().unwrap();
            let group = app.path().join("group");
            if let Some(old) = old {
                fs::create_dir_all(&group).unwrap();
                fs::write(group.join("library-mode"), old).unwrap();
            }
            library(&group).unwrap();
            assert_eq!(fs::read_to_string(group.join("library-mode")).unwrap(), "local");
        }
    }

    #[test]
    // F1754
    fn a_share_waits_until_the_library_is_marked_local_then_reaches_its_folder() {
        let app = tempfile::tempdir().unwrap();
        let group = app.path().join("group");
        let private = app.path().join("library");
        let from = group.join("inbox");
        let path = format!("{ID}/Lesson.pdf");
        fs::create_dir_all(from.join(ID)).unwrap();
        fs::write(from.join(&path), [0, 255, 10]).unwrap();
        shared_file(&from);
        fs::write(group.join("library-mode"), "icloud").unwrap();
        assert_eq!(deliver_mounted(&group, &private), 0);
        assert!(from.join(&path).exists());
        library(&group).unwrap();
        assert_eq!(deliver_mounted(&group, &private), 1);
        assert_eq!(fs::read(private.join("inbox").join(&path)).unwrap(), [0, 255, 10]);
        assert_eq!(deliver_mounted(&group, &private), 0);
    }
}
