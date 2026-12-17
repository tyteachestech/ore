use std::collections::HashMap;
use std::env;
use std::io::{Read, Write};
use std::os::unix::process::{CommandExt, ExitStatusExt};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStderr, Command, Output, Stdio};
use std::sync::{Mutex, OnceLock};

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

/// Use the protocol for the helper in this bundle and for the signed candidate that
/// app:promote hands to Nightly. Other overrides can be scripts or older checkouts.
pub fn command(bin: &Path, args: &[String]) -> (Command, bool) {
    let bundled = !cfg!(any(debug_assertions, feature = "webdriver"))
        || env::current_exe().is_ok_and(|exe| exe.with_file_name("ore-cli") == bin)
        || (cfg!(feature = "webdriver") && bin.ends_with("Ore.app/Contents/MacOS/ore-cli"));
    let mut cmd = Command::new(bin);
    if bundled { cmd.arg("--from-app"); }
    cmd.args(args).arg("--json");
    (cmd, bundled)
}

// Start the bundled runtime while WebKit is loading. It cannot read the library
// until execute sends G, so even an edit during startup is in the first answer.
static FIRST_TODAY: Mutex<Option<(PathBuf, Child)>> = Mutex::new(None);

fn plain_today(cmd: &Command) -> bool {
    cmd.get_args().eq(["--from-app", "today", "--json"])
}

fn pipes(cmd: &mut Command, input: bool) -> &mut Command {
    cmd.stdin(if input { Stdio::piped() } else { Stdio::null() })
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
}

/// Called once at launch. Failure leaves the usual on-demand start intact.
pub fn start_today(cmd: &mut Command) -> bool {
    if !plain_today(cmd) { return false; }
    let Ok(child) = pipes(cmd, true).spawn() else { return false };
    *FIRST_TODAY.lock().unwrap() = Some((cmd.get_program().into(), child));
    true
}

pub fn discard_today() {
    let unused = FIRST_TODAY.lock().unwrap().take();
    if let Some((_, mut child)) = unused {
        let _ = child.kill();
        let _ = child.wait();
    }
}

#[derive(PartialEq)]
enum Start { Ready, Closed, Refused }

fn readiness(mut stdout: impl Read) -> Start {
    let mut first = [0; 1];
    match stdout.read_exact(&mut first) {
        Ok(()) if first == *b"R" => Start::Ready,
        Err(e) if e.kind() == std::io::ErrorKind::UnexpectedEof => Start::Closed,
        _ => Start::Refused,
    }
}

const SIGTRAP: i32 = 5; // Darwin signal.h
const TRAP_EXIT: i32 = 128 + SIGTRAP;

fn trapped(status: std::process::ExitStatus) -> bool {
    status.signal() == Some(SIGTRAP) || status.code() == Some(TRAP_EXIT)
}

enum State { Waiting, Running(u32), Cancelled }

fn jobs() -> &'static Mutex<HashMap<String, State>> {
    static JOBS: OnceLock<Mutex<HashMap<String, State>>> = OnceLock::new();
    JOBS.get_or_init(Default::default)
}

/// Reserve a named job before resolving the login PATH. Cancel and the one-byte
/// permission to run use the same lock. Neither a long wait nor a paste holds it.
#[derive(Default)]
pub struct Job(Option<String>);

impl Job {
    pub fn new(name: Option<String>) -> Result<Self, String> {
        if let Some(id) = &name {
            let mut jobs = jobs().lock().unwrap();
            if jobs.contains_key(id) { return Err("This command is already running.".into()); }
            jobs.insert(id.clone(), State::Waiting);
        }
        Ok(Self(name))
    }

    fn active<T>(&self, action: impl FnOnce(&mut State) -> T) -> Result<T, String> {
        let Some(name) = &self.0 else { return Ok(action(&mut State::Waiting)) };
        match jobs().lock().unwrap().get_mut(name) {
            None | Some(State::Cancelled) => Err("Cancelled.".into()),
            Some(state) => Ok(action(state)),
        }
    }

    pub fn cancel(name: &str) {
        let mut jobs = jobs().lock().unwrap();
        let Some(state) = jobs.get_mut(name) else { return };
        if let State::Running(pid) = std::mem::replace(state, State::Cancelled) {
            let _ = Command::new("kill").args(["-s", "TERM", "--", &format!("-{pid}")]).status();
        }
    }
}

impl Drop for Job {
    fn drop(&mut self) {
        if let Some(name) = &self.0 { jobs().lock().unwrap().remove(name); }
    }
}

/// A Mac runtime can trap before any library code runs. The bundled helper says "R" when
/// ready and cannot open a library until we send "G". Only a trap before that handshake
/// can start one replacement. Even a failed write to the pipe might have delivered a save.
pub fn execute(
    cmd: &mut Command,
    bundled: bool,
    input: Option<&str>,
    job: &Job,
    read_errors: impl Fn(ChildStderr) -> String + Sync,
) -> Result<(Output, String), String> {
    pipes(cmd, bundled || input.is_some());
    let mut waiting = if bundled && input.is_none() && job.0.is_none() && plain_today(cmd) {
        FIRST_TODAY.lock().unwrap()
            .take_if(|(bin, _)| bin.as_os_str() == cmd.get_program())
            .map(|(_, child)| child)
    } else { None };
    // Its own group, so Cancel stops the tools it runs too (yt-dlp, the transcriber).
    if job.0.is_some() { cmd.process_group(0); }
    let mut replaced = false;
    loop {
        let mut child = job.active(|state| {
            waiting.take().map_or_else(|| cmd.spawn(), Ok).inspect(|child| *state = State::Running(child.id()))
        })?
            .map_err(|e| format!("could not run ore: {e}"))?;
        let pipe = child.stderr.take().unwrap();
        let (start, sent, output, errors) = std::thread::scope(|scope| {
            let drain = scope.spawn(|| read_errors(pipe));
            let start = if bundled { readiness(child.stdout.as_mut().unwrap()) } else { Start::Ready };
            let mut stdin = child.stdin.take();
            // A successful go-ahead is final. Never replace this process after it.
            let permission = job.active(|_| {
                if bundled && start == Start::Ready { stdin.as_mut().unwrap().write_all(b"G") }
                else { Ok(()) }
            });
            let mut writer = None;
            if matches!(permission, Ok(Ok(()))) && start == Start::Ready {
                if let (Some(text), Some(mut pipe)) = (input, stdin.take()) {
                    writer = Some(scope.spawn(move || pipe.write_all(text.as_bytes())));
                }
            }
            drop(stdin); // EOF on a refusal, cancellation, or a command with no input.
            let out = child.wait_with_output();
            let sent = permission.map(|go| writer.map_or(go, |w| w.join().unwrap()));
            (start, sent, out, drain.join().unwrap_or_default())
        });
        let sent = sent?;
        let out = output.map_err(|e| format!("could not wait for ore: {e}"))?;
        if start != Start::Ready {
            if start == Start::Closed && !replaced && trapped(out.status) {
                eprintln!("Ore helper stopped before it was ready. Starting one replacement.");
                replaced = true;
                continue;
            }
            return Err("Ore couldn’t start its library helper. No command was sent. Reopen Ore and try again.".into());
        }
        // A command may have explicitly refused an invalid option before reading a large body.
        // Let a failed command report its own error. A short write must never look successful.
        if out.status.success() && sent.is_err() {
            return Err("Ore stopped while receiving data. Check whether your change was saved before trying again.".into());
        }
        return Ok((out, errors));
    }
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
    if code == Some(TRAP_EXIT) || lines.iter().any(|line| line.starts_with("oh no: Bun has crashed.")) {
        return "The library command stopped unexpectedly. If you were saving a change, check whether it was saved before trying again.".into();
    }
    let Some(code) = code else {
        return "ore was stopped before it finished. If you were saving a change, check whether it was saved before trying again.".into();
    };
    let see = format!("Run `ore {command}` in Terminal to see the whole error.");
    // Bun's report of an uncaught error ("error: Cannot find module …") comes after the source lines it quotes.
    let line = lines.iter().find(|l| l.starts_with("error:")).or(lines.first()).map(|l| l.strip_prefix("error:").unwrap_or(l).trim());
    match line {
        Some(line) => format!("ore crashed: {}. {see}", line.trim_end_matches('.')),
        None => format!("ore stopped without saying why (exit code {code}). {see}"),
    }
}

#[cfg(test)]
mod tests {
    use super::{one_line_error, Job};
    use std::io::Read;
    use std::process::{Command, Output};

    // Use a real child with the same pipes as the bundled CLI. The second start sees the
    // first start's mark, and only a command that received the go-ahead records a save.
    fn launches(script: &str, gated: bool, input: Option<&str>) -> (usize, String, Result<(Output, String), String>) {
        let dir = std::env::temp_dir().join(format!("ore-command-{}-{:?}", std::process::id(), std::thread::current().id()));
        std::fs::create_dir(&dir).unwrap();
        let mut cmd = Command::new("/bin/sh");
        cmd.current_dir(&dir).arg("-c").arg(format!("echo start >>started\n{script}"));
        let result = super::execute(&mut cmd, gated, input, &Job::default(), |mut pipe| {
            let mut errors = String::new();
            pipe.read_to_string(&mut errors).unwrap();
            errors
        });
        let started = std::fs::read_to_string(dir.join("started")).unwrap().lines().count();
        let saved = std::fs::read_to_string(dir.join("saved")).unwrap_or_default();
        std::fs::remove_dir_all(dir).unwrap();
        (started, saved, result)
    }

    const SAVE: &str = r#"printf R
        test "$(dd bs=1 count=1 2>/dev/null)" = G || exit 2
        printf saved >>saved
        cat
    "#;

    #[test]
    // F-new-start-helper
    fn only_the_first_plain_today_uses_the_waiting_helper_and_reads_the_current_goal() {
        use std::fs;
        use std::os::unix::fs::PermissionsExt;
        let dir = std::env::temp_dir().join(format!("ore-first-today-{}", std::process::id()));
        fs::create_dir(&dir).unwrap();
        let bin = dir.join("ore-cli");
        fs::write(&bin, r#"#!/bin/sh
            printf R
            printf r >&2
            test "$(dd bs=1 count=1 2>/dev/null)" = G || exit 2
            printf '%s ' "$$"
            cat goal
        "#).unwrap();
        fs::set_permissions(&bin, fs::Permissions::from_mode(0o700)).unwrap();
        let command = || {
            let mut cmd = Command::new(&bin);
            cmd.current_dir(&dir).args(["--from-app", "today", "--json"]);
            cmd
        };
        let run = |mut cmd: Command, input: Option<&str>, job: &Job| {
            let (out, _) = super::execute(&mut cmd, true, input, job, |mut err| {
                let mut text = String::new();
                err.read_to_string(&mut text).unwrap();
                text
            }).unwrap();
            assert!(out.status.success());
            String::from_utf8(out.stdout).unwrap()
        };
        fs::write(dir.join("goal"), "10").unwrap();
        assert!(super::start_today(&mut command()));
        let pid = {
            let mut pending = super::FIRST_TODAY.lock().unwrap();
            let child = &mut pending.as_mut().unwrap().1;
            child.stderr.as_mut().unwrap().read_exact(&mut [0]).unwrap();
            child.id()
        };
        fs::write(dir.join("goal"), "30").unwrap();
        let expected = format!("{pid} 30");
        let mut other = command();
        other.arg("--skill");
        assert!(!super::start_today(&mut other));
        assert_ne!(run(other, None, &Job::default()), expected);
        let other_bin = dir.join("another-cli");
        fs::copy(&bin, &other_bin).unwrap();
        let mut different = Command::new(other_bin);
        different.current_dir(&dir).args(command().get_args());
        assert_ne!(run(different, None, &Job::default()), expected);
        assert_ne!(run(command(), Some("paste"), &Job::default()), expected);
        assert_ne!(run(command(), None, &Job::new(Some("today".into())).unwrap()), expected);
        assert_eq!(run(command(), None, &Job::default()), expected);
        super::discard_today(); // no longer ours to kill
        assert_ne!(run(command(), None, &Job::default()), expected);

        assert!(super::start_today(&mut command()));
        let unused = super::FIRST_TODAY.lock().unwrap().as_ref().unwrap().1.id();
        super::discard_today();
        assert!(super::FIRST_TODAY.lock().unwrap().is_none());
        let status = Command::new("kill").args(["-0", &unused.to_string()]).output().unwrap();
        assert!(!status.status.success(), "the unused child is still present");
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn the_mac_crash_signal_is_a_trap_but_cancel_is_not() {
        use std::os::unix::process::ExitStatusExt;
        use std::process::ExitStatus;
        assert!(super::trapped(ExitStatus::from_raw(5)));
        assert!(super::trapped(ExitStatus::from_raw(133 << 8)));
        assert!(!super::trapped(ExitStatus::from_raw(15)));
        assert!(!super::trapped(ExitStatus::from_raw(143 << 8)));
        assert!(!super::trapped(ExitStatus::from_raw(1 << 8)));
    }

    #[test]
    // F1857
    fn replace_a_trapped_start_only_before_sending_the_command() {
        let script = format!("if ! test -f tried; then touch tried; exit 133; fi\n{SAVE}");
        let paste = "Écouter 音楽 ".repeat(20_000);
        let (started, saved, result) = launches(&script, true, Some(&paste));
        let (out, _) = result.unwrap();
        assert_eq!(started, 2);
        assert_eq!(saved, "saved");
        assert!(out.status.success());
        assert_eq!(out.stdout, paste.as_bytes());

        let (started, saved, result) = launches(&format!("{SAVE}\nexit 133"), true, None);
        assert_eq!(started, 1);
        assert_eq!(saved, "saved");
        let (out, err) = result.unwrap();
        assert_eq!(out.status.code(), Some(133));
        let message = one_line_error(err.as_bytes(), out.status.code(), "review");
        assert!(message.contains("check whether it was saved"));
        assert!(!message.contains("Run `ore"));
        assert!(!one_line_error(b"", None, "review").contains("Run `ore"));
    }

    #[test]
    fn a_second_failed_start_or_a_refusal_never_runs_the_change() {
        for (script, starts) in [("exit 133", 2), ("exit 1", 1), ("exit 143", 1), ("printf X; cat >>saved; exit 133", 1)] {
            let (started, saved, result) = launches(script, true, Some("do not send"));
            assert_eq!(started, starts);
            assert!(saved.is_empty());
            assert!(result.unwrap_err().contains("No command was sent"));
        }
    }

    #[test]
    fn cancel_while_resolving_the_command_prevents_the_first_start() {
        let job = Job::new(Some("add".into())).unwrap();
        Job::cancel("add");
        let mut cmd = Command::new("no-such-helper"); // any actual spawn fails differently
        let result = super::execute(&mut cmd, true, None, &job, |_| String::new());
        assert_eq!(result.unwrap_err(), "Cancelled.");
        drop(job);
        assert!(Job::new(Some("add".into())).is_ok());
    }

    #[test]
    // F1865
    fn cancel_while_waiting_for_ready_withholds_the_command_and_the_paste() {
        use std::io::{BufRead, BufReader};
        let dir = std::env::temp_dir().join(format!("ore-cancel-{}", std::process::id()));
        std::fs::create_dir(&dir).unwrap();
        let mut cmd = Command::new("/bin/sh");
        // SIGTERM can be pending while the real helper is in a synchronous read.
        cmd.current_dir(&dir).arg("-c").arg(r#"
            if ! test -f tried; then touch tried; exit 133; fi
            trap '' TERM
            echo holding >&2
            while ! test -e proceed; do sleep 0.01; done
            printf R
            cat >received
        "#);
        let job = Job::new(Some("paste".into())).unwrap();
        let result = super::execute(&mut cmd, true, Some("private paste"), &job, |pipe| {
            let mut line = String::new();
            BufReader::new(pipe).read_line(&mut line).unwrap();
            if line.is_empty() { return line; } // the first start trapped
            Job::cancel("paste");
            std::fs::write(dir.join("proceed"), "").unwrap();
            line
        });
        let received = std::fs::read(dir.join("received")).unwrap();
        std::fs::remove_dir_all(dir).unwrap();
        assert!(received.is_empty(), "a cancelled helper received {received:?}");
        assert_eq!(result.unwrap_err(), "Cancelled.");
    }

    #[test]
    fn a_refusal_while_sending_a_paste_preserves_the_command_error() {
        let text = "x".repeat(2_000_000);
        let script = "printf R; echo 'ore: unknown skill' >&2; exit 1";
        let (starts, saved, result) = launches(script, true, Some(&text));
        assert_eq!(starts, 1);
        assert!(saved.is_empty());
        let (out, err) = result.unwrap();
        assert_eq!(one_line_error(err.as_bytes(), out.status.code(), "add"), "unknown skill");
    }

    #[test]
    // F1859
    fn progress_can_fill_the_pipe_before_ready_and_unbundled_tools_get_plain_stdin() {
        let script = format!("head -c 262144 /dev/zero >&2\n{SAVE}");
        let (_, _, result) = launches(&script, true, Some("hello"));
        let (out, err) = result.unwrap();
        assert_eq!(err.len(), 262144);
        assert_eq!(out.stdout, b"hello");
        let (started, _, result) = launches("cat; exit 133", false, Some("Ready"));
        assert_eq!(started, 1);
        assert_eq!(result.unwrap().0.stdout, b"Ready");
    }

    #[test]
    // F1854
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
