import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { z } from "zod";
import type { AiStamp } from "../items.ts";
import type { Library } from "../library.ts";
import { loadSkills, type AiJob } from "../skills.ts";
import { aiModel, JOB_OF } from "./models.ts";
import { loadPrompt, type PromptName } from "./prompts.ts";
import { logUsage } from "../usage.ts";

export type Vendor = "claude" | "codex";

export interface AgentTask<T> {
  prompt: PromptName;
  input: unknown;
  files?: string[]; // absolute paths the agent should read
  schema: z.ZodType<T>;
  check?: (data: T, web: WebSeen | undefined, attempt: number) => string | null; // semantic validation beyond the schema
  web?: boolean; // allow web search/fetch
  /** While it runs (claude web tasks): the answer's JSON so far ("" as a run starts over), and a web search starting or done. */
  onProgress?: (p: StreamProgress) => void;
  cwd: string;
  /** Run as one turn of a conversation the vendor's own program keeps (D338): with an `id`, that
   *  session is picked up and `input` is only what is new; with none, one is started. The result names it. */
  session?: { id?: string };
}

/** What one run passes to the vendor's CLI. `resume`: the session to pick up (the task's own, or the one a first
 *  attempt started). */
interface RunOpts { model?: string; resume?: string }

/** What a run spent, as the vendor reports it: claude gives a dollar figure, codex only tokens. */
export interface Usage { input_tokens: number; output_tokens: number; cost_usd?: number; /** How much the model had in front of it on the run's last call: what a session has grown to. */ context_tokens?: number }

export interface AgentResult<T> {
  data: T;
  ai: AiStamp;
  usage: Usage; // summed over retries
  /** How many runs it took: 2 when the first one's output was invalid and it went back to fix. */
  runs: number;
  /** What its web searches and fetches returned (claude: the pages' text; codex: each result's snippet). */
  web?: WebSeen;
  /** The session it ran in, for a task given `session`: pass it back to carry the conversation on. */
  session?: string;
}

/** The pages a run's web searches and fetches returned, each with the text it came back in, so a web
 *  citation can be checked as a library one is: its page must be one the search found, its quote words
 *  returned with that page. */
export interface WebSeen { searched: boolean; pages: { url: string; title: string; text: string }[]; /** codex: each result's snippet, not the page's text, so a quote can't be checked against it. */ snippets?: true }

interface RawRun {
  readDenied?: boolean;
  output: unknown; // parsed JSON (or a string to parse)
  model: string;
  usage: Usage;
  web?: WebSeen;
  session?: string;
}

export const addUsage = (a: Usage, b: Usage): Usage => ({
  input_tokens: a.input_tokens + b.input_tokens,
  output_tokens: a.output_tokens + b.output_tokens,
  ...(a.cost_usd !== undefined || b.cost_usd !== undefined ? { cost_usd: (a.cost_usd ?? 0) + (b.cost_usd ?? 0) } : {}),
  ...(b.context_tokens !== undefined || a.context_tokens !== undefined ? { context_tokens: b.context_tokens ?? a.context_tokens } : {}),
});

type ClaudeTokens = { input_tokens?: number; output_tokens?: number; cache_creation_input_tokens?: number; cache_read_input_tokens?: number };
type ClaudeOut = { total_cost_usd?: number; usage?: ClaudeTokens & { iterations?: ClaudeTokens[] } };
const tokensIn = (u?: ClaudeTokens) => (u?.input_tokens ?? 0) + (u?.cache_creation_input_tokens ?? 0) + (u?.cache_read_input_tokens ?? 0);
// A run that used a tool calls the model more than once and `usage` sums the calls: the last one's input is the session's size.
const claudeUsage = (o: ClaudeOut): Usage => ({
  input_tokens: tokensIn(o.usage),
  output_tokens: o.usage?.output_tokens ?? 0,
  ...(typeof o.total_cost_usd === "number" ? { cost_usd: o.total_cost_usd } : {}),
  ...(o.usage?.iterations?.length ? { context_tokens: tokensIn(o.usage.iterations.at(-1)) } : {}),
});

/** Token counts from codex's `--json` events (`turn.completed` carries each turn's usage). */
export function codexUsage(stdout: string): Usage {
  let u: Usage = { input_tokens: 0, output_tokens: 0 };
  for (const line of stdout.split("\n")) {
    try {
      const e = JSON.parse(line) as { type?: string; usage?: { input_tokens?: number; output_tokens?: number } };
      if (e.type === "turn.completed" && e.usage) u = addUsage(u, { input_tokens: e.usage.input_tokens ?? 0, output_tokens: e.usage.output_tokens ?? 0 });
    } catch { /* not an event line */ }
  }
  return u;
}

/** The AI that runs: ORE_AI, else the one he set for this job (`jobs:` in skills.yaml, D356), else
 *  the library's `ai:`. With no job, the default AI. */
export function chooseVendor(lib: Library, job?: AiJob): Vendor {
  const env = process.env.ORE_AI;
  if (env === "claude" || env === "codex") return env;
  if (env) throw new Error(`ORE_AI must be claude or codex (got "${env}")`);
  try {
    const file = loadSkills(lib);
    return (job && file.jobs?.[job]?.ai) || file.ai || "claude";
  } catch {
    return "claude";
  }
}

const NO_LIMITS = ["minItems", "maxItems", "minLength", "maxLength", "minimum", "maximum"];

/** JSON Schema for the vendor CLIs. Claude keeps the size limits: its CLI checks each reply against them and has the
 *  AI correct one that breaks them within the run, where an empty list used to pass and cost the whole run
 *  (F1562). Codex's strict mode rejects some of them, so it gets none; zod enforces them for both. */
export function vendorSchema(schema: z.ZodType, vendor: Vendor): object {
  const dropped = new Set(["$schema", "pattern", "format", ...(vendor === "claude" ? [] : NO_LIMITS)]);
  const strip = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(strip);
    if (v && typeof v === "object") {
      return Object.fromEntries(
        Object.entries(v)
          .filter(([k]) => !dropped.has(k))
          .map(([k, x]) => [k, strip(x)]),
      );
    }
    return v;
  };
  return strip(z.toJSONSchema(schema)) as object;
}

function userMessage(input: unknown, files: string[]): string {
  const parts = [`Task input (JSON):\n${JSON.stringify(input, null, 2)}`];
  if (files.length) parts.push(`Files to read:\n${files.map((f) => `- ${f}`).join("\n")}`);
  return parts.join("\n\n");
}

const TIMEOUT_MS = 15 * 60_000;

/** Past this a message is piped to the vendor, not passed as an argument. */
const ARG_BYTES = 64_000;

interface Exec { stdout: string; stderr: string; code: number; timedOut: boolean }

/** Runs a vendor CLI; `onLine` sees each line of its stdout as it comes (a stream-json run's events). */
async function exec(cmd: string[], cwd: string, onLine?: (line: string) => void, input?: string): Promise<Exec> {
  // The environment as it is now: with none, Bun hands the child the one this process began with, and a background
  // worker's login PATH (cli background.ts `workerPath`) never reached claude's `#!/usr/bin/env node` (F2165).
  const proc = Bun.spawn(cmd, { cwd, env: process.env, stdin: input === undefined ? "ignore" : new TextEncoder().encode(input), stdout: "pipe", stderr: "pipe" });
  let timedOut = false;
  // At the limit nothing more is read: a program it left running can hold its output open past its end.
  const over = Promise.withResolvers<[string, string, number]>();
  const timer = setTimeout(() => { timedOut = true; proc.kill(); over.resolve(["", "", 143]); }, TIMEOUT_MS);
  const read = async () => {
    if (!onLine) return new Response(proc.stdout).text();
    let all = "";
    let rest = "";
    const dec = new TextDecoder();
    // Progress is a nicety: a listener that throws never stops the run.
    const each = (l: string) => { try { onLine(l); } catch { /* ignore */ } };
    for await (const chunk of proc.stdout) {
      const text = dec.decode(chunk, { stream: true });
      all += text;
      const lines = (rest + text).split("\n");
      rest = lines.pop()!;
      for (const l of lines) each(l);
    }
    if (rest) each(rest);
    return all;
  };
  const [stdout, stderr, code] = await Promise.race([over.promise, Promise.all([read(), new Response(proc.stderr).text(), proc.exited])]);
  clearTimeout(timer);
  return { stdout, stderr, code, timedOut };
}

export type StreamProgress = { partial: string } | { searching: boolean };

/** A stream-json line's news for `onProgress`: a web search starting or its results back, or more of
 *  the structured answer's JSON (claude writes it as the StructuredOutput tool's input, streamed with
 *  --include-partial-messages). `state` keeps the answer's block index in this message and its JSON so far. */
export function streamProgress(line: string, state: { block?: number; json: string; searching?: boolean; model?: string }): StreamProgress | null {
  let e: { type?: string; event?: { type?: string; index?: number; message?: { model?: string }; content_block?: { type?: string; name?: string }; delta?: { type?: string; partial_json?: string } } };
  try { e = JSON.parse(line); } catch { return null; }
  // A tool's results came back: the search is over, and the model is thinking again.
  if (e.type === "user" && state.searching) return (state.searching = false), { searching: false };
  const ev = e.type === "stream_event" ? e.event : undefined;
  // Block indexes start over in every message.
  if (ev?.type === "message_start") {
    state.block = undefined;
    state.model = ev.message?.model ?? state.model;
  }
  if (ev?.type === "content_block_start") {
    state.block = undefined;
    if (ev.content_block?.type !== "tool_use") return null;
    if (ev.content_block.name === "StructuredOutput") {
      state.block = ev.index;
      state.json = "";
    }
    return ev.content_block.name === "WebSearch" || ev.content_block.name === "WebFetch" ? ((state.searching = true), { searching: true }) : null;
  }
  if (ev?.type === "content_block_delta" && ev.index === state.block && ev.delta?.type === "input_json_delta") {
    state.json += ev.delta.partial_json ?? "";
    return { partial: state.json };
  }
  return null;
}

/** The reply so far in a structured answer's half-written JSON (its `reply` string, unescaped), or null. */
export function partialReply(json: string): string | null {
  const m = json.match(/"reply"\s*:\s*"((?:[^"\\]|\\.)*)/);
  if (!m) return null;
  try {
    // A \u escape cut off mid-way waits for the next chunk (an escaped backslash before a u is no escape).
    return JSON.parse(`"${m[1]!.replace(/((?:^|[^\\])(?:\\\\)*)\\u[0-9a-fA-F]{0,3}$/, "$1")}"`) as string;
  } catch {
    return null;
  }
}

/** `claude -p` otherwise loads his own MCP servers, skills, settings and hooks into every call: on
 *  Tyler's Mac 21 MCP servers added ~360k input tokens (~$1.45) to each grade. Ore's tasks need none. */
const CLAUDE_BARE = ["--strict-mcp-config", "--disable-slash-commands", "--setting-sources", ""];

/** The same for `codex exec`, where it matters more: his MCP servers and his ChatGPT account's connectors (mail, files,
 *  the screen) run outside Codex's sandbox, and these calls read text from strangers' pages. Leaving out his config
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

const SIGN_IN = { claude: "Run `claude` and /login, or pick Codex in Settings → AI.", codex: "Run `codex login`, or pick Claude in Settings → AI." };
const OTHER = { claude: "Codex", codex: "Claude" };
/** The next step for a vendor error he can act on: signing in, no connection, out of usage, the vendor's servers
 *  down or busy, a model it won't run. Without one, "claude: API Error: Connection error." on a train left him to
 *  guess whether Ore, the AI or the network had failed (F1388). */
const signInHint = (vendor: Vendor, msg: string) => {
  const step =
    /authenticat|\blog ?in\b|oauth|unauthori[sz]ed|\b401\b|api key/i.test(msg) ? SIGN_IN[vendor]
    : /usage limit|hit your (usage )?limit|rate.?limit|\b429\b|too many requests|\bquota\b/i.test(msg) ? `Wait for it to reset, or pick ${OTHER[vendor]} in Settings → AI.`
    : /connection error|stream disconnected|error sending request|fetch failed|\b(ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|ENETUNREACH|EHOSTUNREACH)\b/i.test(msg) ? "Check your connection, then try again."
    : /overloaded|\b5(00|02|03|04|29)\b|service unavailable|bad gateway/i.test(msg) ? `Try again in a moment, or pick ${OTHER[vendor]} in Settings → AI.`
    : /\bmodel\b/i.test(msg) ? "Pick another model in Settings → AI." : "";
  return step && `${msg.endsWith(".") ? "" : "."} ${step}`;
};
/** claude sends a usage limit's reset time as seconds since 1970 after a bar ("…limit reached|1760000000"): no words. */
const said = (msg: string) => msg.replace(/\|\d{9,}$/, "");

/** The vendor's own reason for a failed run, as one line: codex's `--json` events carry it inside an
 *  `error` event, which is shown by its message, not as the raw JSON line. */
export function vendorFailure(vendor: Vendor, r: Exec): Error {
  if (r.timedOut) return new Error(`${vendor} took over ${TIMEOUT_MS / 60_000} minutes and was stopped; try again`);
  let msg = "";
  if (vendor === "codex")
    for (const line of r.stdout.split("\n").reverse()) {
      try {
        const e = JSON.parse(line) as { type?: string; message?: unknown; error?: { message?: unknown } };
        const m = e.error?.message ?? (e.type === "error" ? e.message : undefined);
        if (typeof m === "string" && m.trim()) { msg = m.trim(); break; }
      } catch { /* not an event line */ }
    }
  msg ||= (r.stderr || r.stdout).trim().split("\n").pop()!.trim();
  return new Error(`${vendor} failed (exit ${r.code})${msg ? `: ${said(msg)}` : " with no output"}${signInHint(vendor, said(msg))}`);
}

/** A `claude -p --output-format json` run's result (or, for a stream-json run, its last `result` event), or why it failed. */
function claudeResult(r: Exec, events?: StreamEvent[]) {
  let out: ClaudeOut & { permission_denials?: { tool_name?: string; tool_input?: { file_path?: string } }[]; is_error?: boolean; subtype?: string; result?: string; structured_output?: unknown; modelUsage?: Record<string, { outputTokens?: number }> };
  try {
    out = events ? (events.findLast((e) => e.type === "result") as typeof out) : JSON.parse(r.stdout);
  } catch {
    throw vendorFailure("claude", r);
  }
  // A stream that ends with no result: its last line is a raw event, so the reason is in stderr if anywhere.
  if (!out) throw vendorFailure("claude", { ...r, stdout: "" });
  if (r.timedOut) throw vendorFailure("claude", r);
  // Claude used up its own corrections: an answer that doesn't fit, so Ore's second try still runs and its cost is counted.
  if (out.subtype === "error_max_structured_output_retries") return { ...out, structured_output: undefined, result: "no answer that fits the schema, after Claude's own corrections" };
  if (out.is_error) {
    // A run refused before it starts (a session it doesn't have) says why on stderr alone.
    const msg = out.result ?? (r.stderr.trim().split("\n").pop()?.trim() || "unknown error");
    throw new Error(`claude: ${said(msg)}${signInHint("claude", said(msg))}`);
  }
  if (r.code !== 0) throw vendorFailure("claude", r);
  return out;
}

const realFile = (f: string) => { try { return realpathSync(f); } catch { return f; } };

/** The tools a claude task gets, and what each may touch (D292). File tools only for a task that names
 *  files: each tool's definition is input on every call, and a task given everything in its input (grading) has
 *  nothing to read. What it may read is those files and no others: a task reads text Ore didn't write (an imported
 *  page, a web result, an attached file), and `Read` allowed bare opens any file on the Mac to whatever that text asks
 *  for. A task that can also reach the web reads its files alone, with no search tools; one that can't may look
 *  through each file's folder (a source's doc.md sits beside its images). The rule names the real path, since
 *  claude refuses one through a symlink (/tmp on a Mac). Files in the task's `cwd` are readable with no rule. */
export function claudeTools(task: Pick<AgentTask<unknown>, "files" | "web">): { tools: string[]; allowed: string[] } {
  const files = [...new Set((task.files ?? []).map(realFile))];
  const read = task.web ? files.map((f) => `Read(/${f})`) : [...new Set(files.map((f) => `Read(/${dirname(f)}/**)`))];
  const web = task.web ? ["WebSearch", "WebFetch"] : [];
  return { tools: [...(files.length ? (task.web ? ["Read"] : ["Read", "Grep", "Glob"]) : []), ...web], allowed: [...read, ...web] };
}

// claude -p with a system prompt, structured output and only the tools the task needs.
async function runClaude(system: string, message: string, schema: object, task: AgentTask<unknown>, { model, resume }: RunOpts): Promise<RawRun> {
  const bin = Bun.which("claude", { PATH: process.env.PATH ?? "" });
  if (!bin) throw new Error("Claude Code isn’t installed (no `claude` on PATH). Install it, or pick Codex in Settings → AI.");
  const { tools, allowed } = claudeTools(task);
  const session = task.session ? (resume ?? crypto.randomUUID()) : undefined;
  // A web task streams its events, so the pages its searches returned can be checked against its citations.
  // A long message (a whole chat handed over, a long source) goes in on stdin: as an argument it is refused by the
  // system past its limit for one (128 KB on Linux; about 1 MB for all of them on a Mac), before claude ever runs (F421).
  const piped = Buffer.byteLength(message) > ARG_BYTES;
  const cmd = [
    bin, "-p", ...(piped ? [] : [message]),
    "--output-format", task.web ? "stream-json" : "json", ...(task.web ? ["--verbose"] : []), ...(task.web && task.onProgress ? ["--include-partial-messages"] : []),
    "--json-schema", JSON.stringify(schema),
    "--system-prompt", system,
    "--tools", tools.join(","),
    ...(allowed.length ? ["--allowedTools", ...allowed] : []),
    "--permission-mode", "dontAsk",
    ...CLAUDE_BARE,
    ...(session ? (resume ? ["--resume", session] : ["--session-id", session]) : ["--no-session-persistence"]),
    ...(model ? ["--model", model] : []),
  ];
  const state = { json: "" };
  // A run (the first, or a retry after a failed check) starts the answer over.
  task.onProgress?.({ partial: "" });
  const onLine = task.web && task.onProgress ? (l: string) => { const p = streamProgress(l, state); if (p) task.onProgress!(p); } : undefined;
  const r = await exec(cmd, task.cwd, onLine, piped ? message : undefined);
  const events = task.web ? streamEvents(r.stdout) : undefined;
  const out = claudeResult(r, events);
  // The model that wrote the most is the one that ran, except on a web task, where the search's own
  // helper model can write more: its stream's `system init` event names the model it ran on.
  const usage = Object.entries(out.modelUsage ?? {}).sort((a, b) => (b[1].outputTokens ?? 0) - (a[1].outputTokens ?? 0));
  const ran = events?.find((e) => e.type === "system" && e.subtype === "init" && typeof e.model === "string")?.model as string | undefined;
  // A session picked up again reports what the whole session has cost so far, not this run: no figure is better than that one.
  const { cost_usd, ...tokens } = claudeUsage(out);
  // A valid JSON answer can still be a guess after a denied read. Only check the files this job requires.
  const readDenied = out.permission_denials?.some(({ tool_name, tool_input }) =>
    tool_name === "Read" && tool_input?.file_path && task.files?.includes(realFile(resolve(task.cwd, tool_input.file_path))));
  return { readDenied, output: out.structured_output ?? out.result, model: ran ?? usage[0]?.[0] ?? model ?? "claude-default", usage: resume ? tokens : { ...tokens, ...(cost_usd !== undefined ? { cost_usd } : {}) }, ...(events ? { web: webSeen(events) } : {}), ...(session ? { session } : {}) };
}

type StreamEvent = { type?: string; subtype?: string; model?: unknown; message?: { content?: unknown }; tool_use_result?: unknown; [k: string]: unknown };
const streamEvents = (stdout: string): StreamEvent[] =>
  stdout.split("\n").flatMap((line) => {
    // The partial messages (one per token) are only for progress, read as they came.
    if (line.startsWith('{"type":"stream_event"')) return [];
    try {
      const e = JSON.parse(line);
      return e && typeof e === "object" ? [e as StreamEvent] : [];
    } catch {
      return []; // not an event line
    }
  });

export const isWebUrl = (s: unknown): s is string => typeof s === "string" && /^https?:\/\//i.test(s.trim());

/** The pages a stream-json run's WebSearch and WebFetch calls returned, each with the text of the
 *  results it came back in: a search's links (its summary's links too), and each URL fetched. A link
 *  inside a fetched page is not a page it returned. */
export function webSeen(events: StreamEvent[]): WebSeen {
  const seen: WebSeen = { searched: false, pages: [] };
  const add = (url: unknown, title: unknown, text: string) => {
    if (!isWebUrl(url)) return;
    const page = seen.pages.find((p) => samePage(p.url, url));
    if (!page) seen.pages.push({ url: url.trim(), title: typeof title === "string" ? title : "", text });
    else {
      if (!page.text.includes(text)) page.text += `\n\n${text}`;
      if (!page.title && typeof title === "string") page.title = title;
    }
  };
  const calls = new Map<string, { name: string; url?: unknown }>(); // tool call id → which tool, and a fetch's URL
  for (const e of events) {
    const content = Array.isArray(e.message?.content) ? (e.message.content as Record<string, unknown>[]) : [];
    if (e.type === "assistant")
      for (const c of content)
        if (c.type === "tool_use" && (c.name === "WebSearch" || c.name === "WebFetch")) {
          seen.searched = true;
          calls.set(String(c.id), { name: c.name, url: (c.input as { url?: unknown })?.url });
        }
    if (e.type !== "user") continue;
    for (const c of content) {
      const call = calls.get(String(c.tool_use_id));
      if (c.type !== "tool_result" || c.is_error || !call) continue;
      const text = typeof c.content === "string" ? c.content : Array.isArray(c.content) ? (c.content as { text?: unknown }[]).map((x) => (typeof x.text === "string" ? x.text : "")).join("\n") : "";
      if (call.name === "WebFetch") {
        add(call.url, "", text);
        continue;
      }
      const results = (e.tool_use_result as { results?: { content?: unknown }[] } | undefined)?.results;
      for (const r of Array.isArray(results) ? results : [])
        for (const l of Array.isArray(r.content) ? (r.content as { url?: unknown; title?: unknown }[]) : []) add(l.url, l.title, text);
      for (const m of text.matchAll(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/gi)) add(m[2], m[1], text);
    }
  }
  return seen;
}

/** Two links to the same page: scheme, "www.", the host's case, a trailing slash and the #fragment don't count. */
export function samePage(a: string, b: string): boolean {
  const key = (u: string) => {
    const m = u.trim().replace(/#.*$/, "").replace(/\/+$/, "").match(/^https?:\/\/(?:www\.)?([^/?]*)(.*)$/i);
    return m ? `${m[1]!.toLowerCase()}${m[2]}` : u;
  };
  return key(a) === key(b);
}

type CodexItem = { type?: string; item?: { type?: string; results?: { url?: unknown; title?: unknown; snippet?: unknown }[] } };
const codexSearch = (line: string): CodexItem | null => {
  if (!line.includes('"web_search"')) return null;
  try {
    const e = JSON.parse(line) as CodexItem;
    return e.item?.type === "web_search" ? e : null;
  } catch { return null; }
};

/** A codex `--json` line as progress: a web search starting or done. codex sends its reply whole, so there is no text to show early. */
export function codexProgress(line: string): StreamProgress | null {
  const e = codexSearch(line);
  return e?.type === "item.started" ? { searching: true } : e?.type === "item.completed" ? { searching: false } : null;
}

/** The searches a codex `--json` run made, and the results each returned (D297). */
export function codexWebSeen(stdout: string): WebSeen {
  const seen: WebSeen = { searched: false, pages: [], snippets: true };
  for (const line of stdout.split("\n")) {
    const e = codexSearch(line);
    if (!e) continue;
    seen.searched = true;
    for (const r of Array.isArray(e.item!.results) ? e.item!.results : [])
      if (isWebUrl(r.url) && !seen.pages.some((p) => samePage(p.url, r.url as string)))
        seen.pages.push({ url: r.url.trim(), title: typeof r.title === "string" ? r.title : "", text: typeof r.snippet === "string" ? r.snippet : "" });
  }
  return seen;
}

/** A setting at the top of his Codex config, which `CODEX_BARE` leaves unread. */
function codexSetting(key: "model" | "model_reasoning_effort"): string | undefined {
  const p = join(process.env.CODEX_HOME ?? join(homedir(), ".codex"), "config.toml");
  if (!existsSync(p)) return undefined;
  const top = readFileSync(p, "utf8").split(/^\[/m)[0]!;
  return top.match(new RegExp(`^${key}\\s*=\\s*"([^"]+)"`, "m"))?.[1];
}
const codexConfiguredModel = () => codexSetting("model");

/** What every `codex exec` Ore starts begins with: none of his tools, but still the model and effort he set there. */
function codexBare(model: string | undefined): string[] {
  const m = model ?? codexConfiguredModel(), effort = codexSetting("model_reasoning_effort");
  return [...CODEX_BARE, ...(m ? ["-m", m] : []), ...(effort ? ["-c", `model_reasoning_effort=${effort}`] : [])];
}

/** The thread a `codex exec --json` run started, which `exec resume` picks up. */
const codexThread = (stdout: string): string | undefined => {
  for (const line of stdout.split("\n")) {
    try { const e = JSON.parse(line) as { type?: string; thread_id?: unknown }; if (e.type === "thread.started" && typeof e.thread_id === "string") return e.thread_id; } catch { /* not an event line */ }
  }
};

// codex exec has no system-prompt flag: instructions go first in the message.
async function runCodex(system: string, message: string, schema: object, task: AgentTask<unknown>, { model, resume }: RunOpts): Promise<RawRun> {
  const bin = Bun.which("codex", { PATH: process.env.PATH ?? "" });
  if (!bin) throw new Error("Codex isn’t installed (no `codex` on PATH). Install it, or pick Claude in Settings → AI.");
  const dir = mkdtempSync(join(tmpdir(), "ore-codex-"));
  const schemaPath = join(dir, "schema.json");
  const outPath = join(dir, "last-message.json");
  writeFileSync(schemaPath, JSON.stringify(schema));
  const prompt = resume ? message : `<instructions>\n${system}\n</instructions>\n\n${message}`;
  const piped = Buffer.byteLength(prompt) > ARG_BYTES;
  const cmd = [
    bin, ...(task.web ? ["--search"] : []), "exec",
    "--json", "--output-schema", schemaPath, "-o", outPath,
    "--skip-git-repo-check", ...(task.session ? [] : ["--ephemeral"]), "-s", "read-only", "-C", task.cwd,
    ...codexBare(model),
    // A thread picked up again already holds the instructions (as `runChatTurn` resumes one, D61).
    ...(resume ? ["resume", resume] : []), piped ? "-" : prompt,
  ];
  // The schema and last message are scratch files: one folder per run, removed when it ends.
  try {
    const r = await exec(cmd, task.cwd, task.web && task.onProgress ? (l) => { const p = codexProgress(l); if (p) task.onProgress!(p); } : undefined, piped ? prompt : undefined);
    if (r.code !== 0 || !existsSync(outPath)) throw vendorFailure("codex", r);
    const session = task.session ? (resume ?? codexThread(r.stdout)) : undefined;
    if (task.session && !session) throw new Error("codex did not report a thread id");
    return { output: readFileSync(outPath, "utf8"), model: model ?? codexConfiguredModel() ?? "codex-default", usage: codexUsage(r.stdout), ...(task.web ? { web: codexWebSeen(r.stdout) } : {}), ...(session ? { session } : {}) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export function parseOutput(output: unknown): unknown {
  if (typeof output !== "string") return output;
  const text = output.trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
  try {
    return JSON.parse(text);
  } catch {
    // Words in place of the answer usually say what went wrong ("must NOT have fewer than 2 items").
    throw new Error(`not JSON: ${text.slice(0, 300) || "an empty reply"}`);
  }
}

/** Who will answer a task, before it runs: a reply stopped while it streams still records its vendor, model and
 *  prompt version (F186). The model is the one picked, or the vendor's default when none is. */
export function aiStampFor(lib: Library, name: PromptName): AiStamp {
  const job = JOB_OF[name];
  const vendor = chooseVendor(lib, job);
  return { vendor, model: aiModel(lib, vendor, job) ?? (vendor === "codex" ? codexConfiguredModel() : undefined) ?? `${vendor}-default`, prompt_version: loadPrompt(name).version };
}

// Run one AI task. Invalid output (bad JSON, schema or check failure) is
// retried once with the error appended; a second failure is an error.
export async function runAgent<T>(lib: Library, task: AgentTask<T>): Promise<AgentResult<T>> {
  const job = JOB_OF[task.prompt];
  const vendor = chooseVendor(lib, job);
  const prompt = loadPrompt(task.prompt);
  const schema = vendorSchema(task.schema, vendor);
  const run = vendor === "claude" ? runClaude : runCodex;
  const opts: RunOpts = { model: aiModel(lib, vendor, job), resume: task.session?.id };
  // A symlink and its target can be different permissions. Name the same file in the prompt and the rule.
  if (vendor === "claude" && task.files) task = { ...task, files: task.files.map(realFile) };
  const request = userMessage(task.input, task.files ?? []);
  let message = request;
  let lastError = "";
  let usage: Usage = { input_tokens: 0, output_tokens: 0 };
  // What every attempt's web search returned: the retry's reason lists the first one's pages, so a retry
  // that cites one of them without searching again is citing a page that was returned.
  let web: WebSeen | undefined;
  let model = opts.model ?? "";
  // Every run's spend goes in usage.jsonl (#547), the failed ones too: what Ore Cloud's allowance is priced from.
  const logged = (runs: number, ok: boolean) =>
    logUsage(lib, { ts: new Date().toISOString(), job: task.prompt, vendor, model, prompt_version: prompt.version, input_tokens: usage.input_tokens, output_tokens: usage.output_tokens, ...(usage.cost_usd !== undefined ? { cost_usd: usage.cost_usd } : {}), runs, ok });
  for (let attempt = 1; attempt <= 2; attempt++) {
    let raw: RawRun;
    try {
      raw = await run(prompt.text, message, schema, task as AgentTask<unknown>, opts);
    } catch (e) {
      if (attempt > 1) logged(attempt - 1, false);
      throw e;
    }
    usage = addUsage(usage, raw.usage);
    model = raw.model;
    if (raw.readDenied) {
      logged(attempt, false);
      throw new Error("Claude couldn’t read the source. Check file access and try again.");
    }
    opts.resume = raw.session ?? opts.resume;
    if (raw.web) web = web ? { ...raw.web, searched: web.searched || raw.web.searched, pages: [...web.pages, ...raw.web.pages.filter((p) => !web!.pages.some((q) => samePage(q.url, p.url)))] } : raw.web;
    try {
      const parsed = task.schema.safeParse(parseOutput(raw.output));
      if (!parsed.success) throw new Error(parsed.error.issues.slice(0, 5).map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("; "));
      const problem = task.check?.(parsed.data, web, attempt);
      if (problem) throw new Error(problem);
      logged(attempt, true);
      return { data: parsed.data, ai: { vendor, model: raw.model, prompt_version: prompt.version }, usage, runs: attempt, ...(web ? { web } : {}), ...(raw.session ? { session: raw.session } : {}) };
    } catch (e) {
      lastError = (e as Error).message;
      // In a session the task is already there: only the reason goes back.
      message = `${task.session ? "" : `${request}\n\n`}Your previous output was invalid: ${lastError}\nReturn only JSON that matches the schema.`;
    }
  }
  logged(2, false);
  throw new Error(`${vendor} returned invalid ${task.prompt} output twice: ${lastError}`);
}

export interface ChatRun {
  output: unknown;
  model: string;
  /** Pass back on the next turn to continue the same conversation. */
  session: string;
}

// One turn of a chat (D61), through the vendor's own program on his plan: `claude -p` keeps the
// conversation under a session id it is given; `codex exec` under the thread id it reports, picked
// up again with `exec resume`. No tools: everything the chat needs is in the first message.
/** `onProgress` (claude only): the reply so far as it is written, a few times a second, with the session it is
 *  written in, which a run stopped part way never returns (D296). */
export async function runChatTurn(lib: Library, a: { prompt: PromptName; system: string; message: string; schema: object; session?: string; cwd: string; onProgress?: (p: { reply: string; session: string; model: string }) => void }): Promise<ChatRun & { vendor: Vendor }> {
  const job = JOB_OF[a.prompt];
  const vendor = chooseVendor(lib, job);
  const model = aiModel(lib, vendor, job);
  // Its spend goes in usage.jsonl as runAgent's does (#547).
  const logged = (ran: string, usage: Usage, ok = true) =>
    logUsage(lib, { ts: new Date().toISOString(), job: a.prompt, vendor, model: ran, prompt_version: loadPrompt(a.prompt).version, input_tokens: usage.input_tokens, output_tokens: usage.output_tokens, ...(usage.cost_usd !== undefined ? { cost_usd: usage.cost_usd } : {}), runs: 1, ok });
  if (vendor === "claude") {
    const bin = Bun.which("claude", { PATH: process.env.PATH ?? "" });
    if (!bin) throw new Error("Claude Code isn’t installed (no `claude` on PATH). Install it, or pick Codex in Settings → AI.");
    const session = a.session ?? crypto.randomUUID();
    const piped = Buffer.byteLength(a.message) > ARG_BYTES;
    const cmd = [
      bin, "-p", ...(piped ? [] : [a.message]),
      ...(a.onProgress ? ["--output-format", "stream-json", "--verbose", "--include-partial-messages"] : ["--output-format", "json"]),
      "--json-schema", JSON.stringify(a.schema),
      "--system-prompt", a.system,
      "--tools", "",
      "--permission-mode", "dontAsk",
      ...CLAUDE_BARE,
      ...(a.session ? ["--resume", session] : ["--session-id", session]),
      ...(model ? ["--model", model] : []),
    ];
    const state: { json: string; model?: string } = { json: "" };
    let last = 0;
    const r = await exec(cmd, a.cwd, a.onProgress && ((line) => {
      const p = streamProgress(line, state);
      if (!p || !("partial" in p) || Date.now() - last < 50) return;
      const reply = partialReply(p.partial);
      if (reply) (last = Date.now()), a.onProgress!({ reply, session, model: state.model ?? model ?? "claude-default" });
    }), piped ? a.message : undefined);
    const out = claudeResult(r, a.onProgress ? streamEvents(r.stdout) : undefined);
    const usage = Object.entries(out.modelUsage ?? {}).sort((x, y) => (y[1].outputTokens ?? 0) - (x[1].outputTokens ?? 0));
    const ran = usage[0]?.[0] ?? model ?? "claude-default";
    // A resumed session reports what the whole session has cost so far, so a follow-up keeps only its tokens (as runClaude).
    const { cost_usd, ...tokens } = claudeUsage(out);
    const spent = a.session ? tokens : { ...tokens, ...(cost_usd !== undefined ? { cost_usd } : {}) };
    if (out.subtype === "error_max_structured_output_retries") {
      logged(ran, spent, false);
      throw new Error("Claude couldn’t put its answer in the form Ore reads. Ask again.");
    }
    logged(ran, spent);
    return { vendor, output: out.structured_output ?? out.result, model: ran, session };
  }
  const bin = Bun.which("codex", { PATH: process.env.PATH ?? "" });
  if (!bin) throw new Error("Codex isn’t installed (no `codex` on PATH). Install it, or pick Claude in Settings → AI.");
  const dir = mkdtempSync(join(tmpdir(), "ore-codex-"));
  const schemaPath = join(dir, "schema.json");
  const outPath = join(dir, "last-message.json");
  writeFileSync(schemaPath, JSON.stringify(a.schema));
  const message = a.session ? a.message : `<instructions>\n${a.system}\n</instructions>\n\n${a.message}`;
  const piped = Buffer.byteLength(message) > ARG_BYTES;
  const cmd = [
    bin, "exec", "--json", "--output-schema", schemaPath, "-o", outPath,
    "--skip-git-repo-check", "-s", "read-only", "-C", a.cwd, ...codexBare(model),
    ...(a.session ? ["resume", a.session] : []), piped ? "-" : message,
  ];
  try {
    const r = await exec(cmd, a.cwd, undefined, piped ? message : undefined);
    if (r.code !== 0 || !existsSync(outPath)) throw vendorFailure("codex", r);
    const session = a.session ?? codexThread(r.stdout);
    if (!session) throw new Error("codex did not report a thread id");
    const ran = model ?? codexConfiguredModel() ?? "codex-default";
    logged(ran, codexUsage(r.stdout));
    return { vendor, output: readFileSync(outPath, "utf8"), model: ran, session };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
