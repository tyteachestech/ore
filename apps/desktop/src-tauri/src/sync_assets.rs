use std::path::Path;

// Tauri checks each asset's canonical path. Drop the old physical directory and allow only the verified
// copy still selected by this launch's ~/Ore. A second link change must never extend the scope.
pub fn switch(home: &Path, root: &Path, original: &Path, local: &Path, mut set: impl FnMut(&Path, bool) -> bool) -> bool {
    root == home.join("Ore")
        && original == home.join("Library/Mobile Documents/iCloud~com~tylerpoelking~ore/Documents")
        && set(original, false)
        && local.parent() == Some(home.join("Ore Libraries").as_path())
        && local.is_dir()
        && root.canonicalize().ok().as_deref() == Some(local)
        && set(local, true)
}

#[cfg(test)]
mod tests {
    use std::{env, fs, os::unix::fs::symlink};

    #[test]
    fn refreshes_only_the_active_copy_and_closes_the_old_folder_even_if_the_link_is_stale() {
        let home = env::temp_dir().canonicalize().unwrap().join(format!("ore-scope-{}", std::process::id()));
        fs::create_dir(&home).unwrap();
        let root = home.join("Ore");
        let old = home.join("Library/Mobile Documents/iCloud~com~tylerpoelking~ore/Documents");
        let local = home.join("Ore Libraries/Mac-123456");
        let other = home.join("elsewhere");
        for path in [&old, &local, &other] {
            fs::create_dir_all(path).unwrap();
        }
        symlink(&local, &root).unwrap();
        let mut changes = Vec::new();
        let mut apply = |path: &super::Path, allow| { changes.push((path.to_owned(), allow)); true };
        assert!(super::switch(&home, &root, &old, &local, &mut apply));
        fs::remove_file(&root).unwrap();
        symlink(&other, &root).unwrap();
        assert!(!super::switch(&home, &root, &old, &local, &mut apply));
        assert!(!super::switch(&home, &root, &old, &other, &mut apply));
        assert!(!super::switch(&home, &other, &old, &local, &mut apply));
        assert_eq!(changes, vec![(old.clone(), false), (local, true), (old.clone(), false), (old, false)]);
        fs::remove_dir_all(home).unwrap();
    }
}
