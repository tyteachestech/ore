use std::env;
use std::path::{Path, PathBuf};

/// A release must keep the same command code through a pull or a rollback (D30).
/// Only Nightly and development builds can opt into another CLI for a test.
pub fn resolve(home: &Path, path: &str) -> Result<PathBuf, String> {
    let bundled = env::current_exe().map_err(|e| e.to_string())?.with_file_name("ore-cli");
    if !cfg!(any(debug_assertions, feature = "webdriver")) {
        return (bundled.is_file() && !bundled.is_symlink()).then_some(bundled)
            .ok_or_else(|| "Ore's bundled CLI is missing. Restore the previous build.".to_string());
    }
    let override_bin = env::var("ORE_BIN").unwrap_or_default();
    let bins = [PathBuf::from(override_bin.trim()), bundled, home.join(".bun/bin/ore")];
    bins.into_iter()
        .chain(path.split(':').filter(|d| !d.is_empty()).map(|d| Path::new(d).join("ore")))
        .find(|p| p.is_file())
        .ok_or_else(|| "ore CLI not found. Run `bun link` in packages/cli.".to_string())
}
