// Imports nothing: a sweep reads it before its worktree has its packages.
/** What every `codex exec` starts with, as `CLAUDE_BARE` for Claude. It matters more here: his MCP servers and his
 *  ChatGPT account's connectors (mail, files, the screen) run outside Codex's sandbox, and these calls read text from strangers' pages. Leaving out his config
 *  drops the servers; the account's apps and Codex's own app tools come on by default and are turned off by name.
 *  Measured on Tyler's Mac, Codex 0.178.0 (2026-12-30): 1,353 tools listed with his config left out alone, none with these.
 *  `bun run sweep` starts its testers with the same. */
export const CODEX_BARE = [
  "--ignore-user-config",
  ...["apps", "plugins", "remote_plugin", "plugin_sharing", "computer_use", "browser_use", "browser_use_external", "browser_use_full_cdp_access",
    "in_app_browser", "in_app_local_automation", "hooks", "memories", "chronicle", "image_generation", "tool_suggest",
    "skill_mcp_dependency_install", "realtime_conversation", "shell_snapshot"].flatMap((f) => ["-c", `features.${f}=false`]),
  "-c", "skills.include_instructions=false", "-c", "approval_policy=never", "-c", "allow_login_shell=false",
];
