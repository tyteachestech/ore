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

/// Bundled library commands need only the base PATH. Do not queue a local read behind
/// the login shell: startup files can wait for a network volume or a prompt.
pub fn for_command(home: &Path, args: &[String], login: impl FnOnce() -> &'static str) -> Result<(PathBuf, &'static str), String> {
    let name = args.first().map(String::as_str).unwrap_or_default();
    let sub = args.get(1).map(String::as_str);
    let local = matches!(name, "ls" | "today" | "skills" | "show" | "due" | "stats" | "questions" | "tries" | "backlinks"
        | "search" | "excerpt" | "review" | "session" | "opened" | "notes" | "cards")
        || name == "card" && sub == Some("show")
        || name == "feed" && matches!(sub, None | Some("--cached"))
        || name == "sync" && sub == Some("status");
    if local {
        match resolve(home, "") {
            Ok(bin) => return Ok((bin, "")),
            Err(e) if !cfg!(any(debug_assertions, feature = "webdriver")) => return Err(e),
            _ => {} // A development checkout may have its CLI only on the login PATH.
        }
    }
    let path = login();
    resolve(home, path).map(|bin| (bin, path))
}

/// Return the CLI error without its prefix. If the process stopped first, give the safest next step.
pub fn one_line_error(stderr: &[u8], code: Option<i32>, command: &str) -> String {
    let text = String::from_utf8_lossy(stderr);
    let lines: Vec<&str> = text.lines().map(str::trim).filter(|l| !l.is_empty()).collect();
    if let Some(line) = lines.iter().find(|l| l.starts_with("ore:")) {
        return line["ore:".len()..].trim().to_string();
    }
    if lines.iter().any(|l| l.contains("bun: No such file") || l.contains("bun: not found")) {
        return "Ore can't run its `ore` command: Bun isn't installed or isn't on your PATH. Install Bun from bun.sh, then reopen Ore.".into();
    }
    // A runtime report cannot tell us how far the command got. Never suggest repeating a write.
    if lines.iter().any(|line| line.starts_with("oh no: Bun has crashed.")) {
        return "The library command stopped unexpectedly. If you were saving a change, check whether it was saved before trying again.".into();
    }
    let see = format!("Run `ore {command}` in Terminal to see the whole error.");
    // Bun's report of an uncaught error ("error: Cannot find module …") comes after the source lines it quotes.
    let line = lines.iter().find(|l| l.starts_with("error:")).or(lines.first()).map(|l| l.strip_prefix("error:").unwrap_or(l).trim());
    match (line, code) {
        (Some(line), _) => format!("ore crashed: {}. {see}", line.trim_end_matches('.')),
        (None, Some(code)) => format!("ore stopped without saying why (exit code {code}). {see}"),
        (None, None) => format!("ore was stopped before it finished. {see}"),
    }
}

#[cfg(test)]
mod tests {
    use super::one_line_error;

    #[test]
    fn a_runtime_crash_does_not_ask_for_the_write_again() {
        // Bun's crash report starts with a rule. It can include file names and a report URL.
        let report = b"============================================================\nBun v1.4.4\nArgs: ore review example\npanic(main thread): Trap instruction\noh no: Bun has crashed. This indicates a bug in Bun, not your code.\n";
        assert_eq!(
            one_line_error(report, None, "review"),
            "The library command stopped unexpectedly. If you were saving a change, check whether it was saved before trying again."
        );
    }

    #[test]
    fn says_what_failed_and_what_to_do() {
        assert_eq!(one_line_error(b"ore: no such source\n", Some(1), "show"), "no such source");
        assert!(one_line_error(b"env: bun: No such file or directory\n", Some(127), "ls").contains("Install Bun"));
        let crash = one_line_error(b"1 | import x from 'y'\nerror: Cannot find module 'y'\n    at /a.ts:1\n", Some(1), "ls");
        assert_eq!(crash, "ore crashed: Cannot find module 'y'. Run `ore ls` in Terminal to see the whole error.");
        assert!(one_line_error(b"", Some(3), "ls").contains("exit code 3"));
        assert!(one_line_error(b"", None, "ls").starts_with("ore was stopped"));
    }
}
