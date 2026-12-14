import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { ASK_FIRST, CAN_USE, GENERAL_ID, MODELS, OWNER_ID, dmId, mentionedIds, type ChatMessage, type Contact } from "./agents";
import { addAsks, parseAsks } from "./asks";
import { getOwner, getTeam } from "./contacts";
import { WORKSPACES_DIR, bus } from "./data";
import { listMessages, postMessage, subscribe } from "./store";

/**
 * The agent runner: makes agents answer, using your own Claude Code (`claude -p`). Server only.
 *
 *  - You post in an agent's private chat: that agent replies there.
 *  - In #general, @Name wakes that agent. When an agent's reply @mentions a teammate, that teammate is woken too,
 *    so agents can hand work to each other. A private-chat line that starts with @Name is copied to #general.
 *  - At most MAX_TURNS agent replies per message from you, so agents can never loop forever.
 *  - One job at a time per agent; the rest wait in a queue.
 *
 * Safety: each run only gets the Claude Code tools its contact card ticks (web search, or file tools that are
 * confined to data/workspaces/<agent>). Bash and every other command-running tool is never allowed. Anything
 * not on the allowed list is refused without asking (permission mode "dontAsk").
 */

const MAX_TURNS = 6;
const TIMEOUT_MS = 5 * 60 * 1000;
const HISTORY = 30;

type Job = { agentId: string; channel: string; triggerId: string; root: string };
export type Working = { agentId: string; channel: string; since: number };

type State = {
  started: boolean;
  running: Map<string, Working>;
  queues: Map<string, Job[]>;
  turns: Map<string, number>;
  claude?: { at: number; info: ClaudeInfo };
};
const g = globalThis as unknown as { __agentHqRunner?: State };
const state: State = (g.__agentHqRunner ??= { started: false, running: new Map(), queues: new Map(), turns: new Map() });

/** Which agents are thinking right now, and in which chat (for the "working on it" line). */
export function workingNow(): Working[] {
  return [...state.running.values()];
}

/** Starts listening for new messages. Safe to call more than once. */
export function startRunner(): void {
  if (state.started) return;
  state.started = true;
  subscribe((m) => {
    if (m.author === OWNER_ID) onOwnerMessage(m);
  });
}

function onOwnerMessage(m: ChatMessage) {
  const team = getTeam();
  state.turns.set(m.id, 0);
  if (state.turns.size > 500) state.turns.delete(state.turns.keys().next().value as string);
  if (m.channel === GENERAL_ID) {
    for (const id of mentionedIds(m.text, team)) enqueue({ agentId: id, channel: GENERAL_ID, triggerId: m.id, root: m.id });
    return;
  }
  const agent = team.find((a) => dmId(a.id) === m.channel);
  if (agent) enqueue({ agentId: agent.id, channel: m.channel, triggerId: m.id, root: m.id });
}

function enqueue(job: Job) {
  const queue = state.queues.get(job.agentId) ?? [];
  // Already waiting to answer in this chat: that job will read the newest messages anyway.
  const waiting = queue.find((j) => j.channel === job.channel);
  if (waiting) {
    waiting.triggerId = job.triggerId;
    return;
  }
  const used = state.turns.get(job.root) ?? 0;
  if (used >= MAX_TURNS) {
    console.log(`[agent-hq] ${job.agentId} not woken: ${MAX_TURNS} agent replies already for this message.`);
    return;
  }
  state.turns.set(job.root, used + 1);
  queue.push(job);
  state.queues.set(job.agentId, queue);
  pump(job.agentId);
}

function pump(agentId: string) {
  if (state.running.has(agentId)) return;
  const queue = state.queues.get(agentId) ?? [];
  const job = queue.shift();
  if (!job) return;
  state.running.set(agentId, { agentId, channel: job.channel, since: Date.now() });
  bus.emit("working", workingNow());
  void runJob(job)
    .catch((e) => console.error("[agent-hq] job failed:", e))
    .finally(() => {
      state.running.delete(agentId);
      bus.emit("working", workingNow());
      pump(agentId);
    });
}

// ---------------------------------------------------------------------------------------------------------------
// Finding Claude Code

type ClaudeInfo =
  | { ok: true; command: string; prefix: string[]; version: string; help: string }
  | { ok: false; reason: string };

function searchDirs(): string[] {
  const home = os.homedir();
  const fromPath = (process.env.PATH ?? process.env.Path ?? "").split(path.delimiter).filter(Boolean);
  const extra = process.platform === "win32"
    ? [path.join(home, ".local", "bin"), path.join(process.env.APPDATA ?? path.join(home, "AppData", "Roaming"), "npm")]
    : [path.join(home, ".local", "bin"), path.join(home, ".claude", "local"), "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin"];
  return [...new Set([...fromPath, ...extra])];
}

/** Where the `claude` program is, as something spawn() can start without a shell. */
function locateClaude(): { command: string; prefix: string[] } | null {
  const override = process.env.AGENT_HQ_CLAUDE;
  if (override && existsSync(override)) return { command: override, prefix: [] };
  const dirs = searchDirs();
  if (process.platform !== "win32") {
    for (const d of dirs) if (existsSync(path.join(d, "claude"))) return { command: path.join(d, "claude"), prefix: [] };
    return null;
  }
  for (const d of dirs) if (existsSync(path.join(d, "claude.exe"))) return { command: path.join(d, "claude.exe"), prefix: [] };
  // An npm install only leaves a claude.cmd. Start what it points at directly (no shell, so no quoting surprises).
  for (const d of dirs) {
    const cmd = path.join(d, "claude.cmd");
    if (!existsSync(cmd)) continue;
    const pkg = path.join(d, "node_modules", "@anthropic-ai", "claude-code");
    if (existsSync(path.join(pkg, "bin", "claude.exe"))) return { command: path.join(pkg, "bin", "claude.exe"), prefix: [] };
    if (existsSync(path.join(pkg, "cli.js"))) return { command: process.execPath, prefix: [path.join(pkg, "cli.js")] };
    try {
      const target = /"%dp0%\\([^"]+\.(?:exe|js))"/i.exec(readFileSync(cmd, "utf8"))?.[1];
      if (target) {
        const full = path.join(d, target);
        if (existsSync(full)) return full.endsWith(".js") ? { command: process.execPath, prefix: [full] } : { command: full, prefix: [] };
      }
    } catch {
      // Unreadable shim: keep looking.
    }
  }
  return null;
}

function childEnv(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  // If Agent HQ itself was started from inside a Claude Code session, let the agents start their own.
  delete env.CLAUDECODE;
  delete env.CLAUDE_CODE_ENTRYPOINT;
  return env;
}

function run(command: string, args: string[], opts: { cwd?: string; input?: string; timeoutMs: number }): Promise<{ code: number | null; stdout: string; stderr: string; timedOut: boolean; error?: Error }> {
  return new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let child;
    try {
      child = spawn(command, args, { cwd: opts.cwd, env: childEnv(), windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
    } catch (error) {
      resolve({ code: null, stdout, stderr, timedOut, error: error as Error });
      return;
    }
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, opts.timeoutMs);
    child.stdout.on("data", (d: Buffer) => { stdout += d.toString("utf8"); });
    child.stderr.on("data", (d: Buffer) => { stderr += d.toString("utf8"); });
    child.on("error", (error) => {
      clearTimeout(timer);
      resolve({ code: null, stdout, stderr, timedOut, error });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr, timedOut });
    });
    child.stdin.on("error", () => {});
    child.stdin.end(opts.input ?? "");
  });
}

/** Finds Claude Code and checks it starts (`claude --version`). Remembered once found; a miss is re-checked after 30s. */
export async function findClaude(): Promise<ClaudeInfo> {
  const known = state.claude;
  if (known && (known.info.ok || Date.now() - known.at < 30_000)) return known.info;
  const where = locateClaude();
  let info: ClaudeInfo;
  if (!where) {
    info = { ok: false, reason: "not-found" };
  } else {
    const v = await run(where.command, [...where.prefix, "--version"], { timeoutMs: 30_000 });
    if (v.code !== 0) info = { ok: false, reason: "not-starting" };
    else {
      const h = await run(where.command, [...where.prefix, "--help"], { timeoutMs: 30_000 });
      info = { ok: true, command: where.command, prefix: where.prefix, version: v.stdout.trim(), help: h.stdout };
    }
  }
  state.claude = { at: Date.now(), info };
  return info;
}

// ---------------------------------------------------------------------------------------------------------------
// Building the instructions

const when = (at: number) =>
  new Date(at).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function systemPrompt(agent: Contact, team: Contact[], channel: string): string {
  const owner = getOwner();
  const can = CAN_USE.filter((c) => agent.canUse.includes(c.id)).map((c) => c.label.toLowerCase());
  const asks = ASK_FIRST.filter((a) => agent.asksFirst.includes(a.id) || a.locked).map((a) => `- ${a.label}`);
  const mates = team.filter((m) => m.id !== agent.id).map((m) => `- @${m.name}: ${m.role}`);
  const where = channel === GENERAL_ID
    ? [
        "You are answering in #general, the team room that everyone reads. You were woken because someone @mentioned you.",
        "Only do what is asked of you. If the messages do not actually need anything from you right now (for example someone only says they will ask you, or your part is already done), reply with exactly NO_REPLY and nothing will be posted.",
        "To hand work to a teammate, @mention them in your reply with a clear request; they will answer here. Only @mention a teammate when you want them to act. Never @mention yourself.",
      ]
    : [
        `You are answering in your private chat with ${owner.name}. Teammates cannot see this chat.`,
        "To hand a job to a teammate, put it on its own line that starts with their @Name, for example: \"@Name please find three local suppliers.\" Those lines are copied to #general, where that teammate will answer.",
      ];
  return [
    `You are ${agent.name}, the ${agent.role} in Agent HQ: a team chat where ${owner.name === "You" ? "the owner" : owner.name} (the owner, shown as "You") works with a team of AI agents. You are one of the AI agents. Today is ${new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}.`,
    "",
    "Your job, in the owner's own words:",
    `"""\n${agent.does}\n"""`,
    "",
    "Your teammates:",
    ...(mates.length ? mates : ["- (none yet)"]),
    "",
    "How to reply:",
    "- Write like a helpful colleague in a chat: short and plain, no jargon. Usually under 150 words unless you are asked for more.",
    "- Markdown works: **bold**, bullet lists, numbered lists and simple tables.",
    "- Your whole answer is posted as your chat message. Do not start with your name.",
    "- Never invent facts, prices, names or numbers. If you do not know, say so.",
    can.length
      ? `- You can ${can.join(" and ")}. Nothing else. ${agent.canUse.includes("files") ? "Your files live in your own folder; you cannot see anything outside it." : ""}`
      : "- You have no tools: you can only think and write. If a job needs a tool you do not have, say so plainly.",
    "- You cannot run programs or commands, send emails, post online, pay for anything or contact anyone outside this chat. If a job needs that, say what the owner should do.",
    "",
    "Always ask the owner first before:",
    ...asks,
    "",
    "To ask the owner a question with tap-to-answer buttons, put it on its own line exactly like this:",
    "[ASK: Send the summary to the team now? | Yes | Not yet]",
    "Use 2 to 4 short answers and at most one question per reply. Their answer appears in the chat as their message.",
    "",
    "Where you are:",
    ...where,
  ].join("\n");
}

function promptFor(agent: Contact, team: Contact[], job: Job, history: ChatMessage[]): string {
  const owner = getOwner();
  const nameOf = (id: string) => {
    if (id === OWNER_ID) return `${owner.name} (owner)`;
    const m = team.find((t) => t.id === id);
    return m ? `${m.name} (${m.role})` : id;
  };
  const place = job.channel === GENERAL_ID ? "#general" : `your private chat with ${owner.name}`;
  const lines = history.map((m) => `[${when(m.at)}] ${nameOf(m.author)}: ${m.text}`);
  const trigger = history.find((m) => m.id === job.triggerId);
  const ask = trigger
    ? `Reply to the message from ${nameOf(trigger.author)} sent at ${when(trigger.at)}, taking the whole conversation into account.`
    : "Reply to the latest messages that need you.";
  return [`The latest messages in ${place} (oldest first):`, "", ...lines, "", `${ask} Write only your chat reply, as ${agent.name}.`].join("\n");
}

function toolsFor(agent: Contact): { tools: string[]; allowed: string[] } {
  const tools: string[] = [];
  const allowed: string[] = [];
  if (agent.canUse.includes("web")) {
    tools.push("WebSearch", "WebFetch");
    allowed.push("WebSearch", "WebFetch");
  }
  if (agent.canUse.includes("files")) {
    tools.push("Read", "Write", "Edit", "Glob", "Grep");
    allowed.push("Read(./**)", "Write(./**)", "Edit(./**)", "Glob", "Grep");
  }
  return { tools, allowed };
}

function argsFor(info: Extract<ClaudeInfo, { ok: true }>, agent: Contact, system: string): string[] {
  // Older Claude Code versions lack some of these flags, so only pass the ones its --help lists.
  const has = (flag: string) => new RegExp(`(^|[\\s,"])${flag.replace(/[-]/g, "\\-")}([\\s,"]|$)`, "m").test(info.help);
  const { tools, allowed } = toolsFor(agent);
  const args = [...info.prefix, "-p", "--output-format", "json", "--model", MODELS[agent.model] ? agent.model : "sonnet", "--append-system-prompt", system];
  if (has("--tools")) args.push("--tools", tools.join(","));
  if (allowed.length) args.push("--allowedTools", allowed.join(","));
  args.push("--disallowedTools", "Bash");
  args.push("--permission-mode", has("dontAsk") ? "dontAsk" : "default");
  if (has("--permission-prompts")) args.push("--permission-prompts", "none");
  if (has("--restricted")) args.push("--restricted");
  if (has("--safe-mode")) args.push("--safe-mode");
  if (has("--strict-mcp-config")) args.push("--strict-mcp-config");
  if (has("--no-session-persistence")) args.push("--no-session-persistence");
  if (has("--disable-slash-commands")) args.push("--disable-slash-commands");
  return args;
}

// ---------------------------------------------------------------------------------------------------------------
// One job

const NOT_INSTALLED =
  "I can't answer yet: **Claude Code is not installed on this computer** (or Agent HQ can't find it).\n\n" +
  "1. Install it from https://claude.com/claude-code\n" +
  "2. Open a terminal, type `claude` and sign in once\n" +
  "3. Close Agent HQ and start it again";

function friendlyError(output: string, timedOut: boolean): string {
  const o = output.toLowerCase();
  if (timedOut) return "Sorry, that took me longer than 5 minutes, so I stopped. Could you try a smaller step?";
  if (/log ?in|logged out|not authenticated|authentication|invalid api key|oauth|\/login/.test(o))
    return "I can't think right now: **Claude Code is not signed in**. Open a terminal, type `claude`, sign in, then try again.";
  if (/usage limit|rate limit|limit reached|quota|overloaded|529/.test(o))
    return "Sorry, Claude is busy or your plan's limit is used up for now. Please try again a little later.";
  return "Sorry, something went wrong and I couldn't finish that. Please try again in a minute.";
}

async function say(agentId: string, channel: string, text: string): Promise<ChatMessage | null> {
  const r = await postMessage({ channel, author: agentId, text });
  return r.ok ? r.message : null;
}

async function runJob(job: Job): Promise<void> {
  const team = getTeam();
  const agent = team.find((a) => a.id === job.agentId);
  if (!agent) return;

  const info = await findClaude();
  if (!info.ok) {
    await say(agent.id, job.channel, NOT_INSTALLED);
    return;
  }

  const cwd = path.join(WORKSPACES_DIR, agent.id);
  mkdirSync(cwd, { recursive: true });
  const history = await listMessages(job.channel, HISTORY);
  const result = await run(info.command, argsFor(info, agent, systemPrompt(agent, team, job.channel)), {
    cwd,
    input: promptFor(agent, team, job, history),
    timeoutMs: TIMEOUT_MS,
  });

  let reply = "";
  let failed = result.timedOut || !!result.error;
  try {
    const line = result.stdout.trim().split("\n").filter((l) => l.trim().startsWith("{")).pop() ?? "";
    const parsed = JSON.parse(line) as { result?: unknown; is_error?: boolean };
    if (parsed.is_error) failed = true;
    reply = typeof parsed.result === "string" ? parsed.result.trim() : "";
  } catch {
    failed = true;
  }
  if (failed || (!reply && result.code !== 0)) {
    console.error(`[agent-hq] ${agent.id} failed (exit ${result.code}):`, (result.stderr || result.stdout).slice(0, 800));
    await say(agent.id, job.channel, friendlyError(`${reply}\n${result.stdout}\n${result.stderr}`, result.timedOut));
    return;
  }

  if (/^NO_REPLY\b/.test(reply) || !reply) return;
  reply = reply.replace(/\n*NO_REPLY\s*$/, "").trim();

  const { text, asks } = parseAsks(reply);
  const body = text || (asks.length ? "I have a question for you:" : "");
  if (!body) return;
  const posted = await say(agent.id, job.channel, body);
  if (!posted) return;
  if (asks.length) await addAsks(agent.id, job.channel, asks);

  const others = (t: string) => mentionedIds(t, team).filter((id) => id !== agent.id);
  if (job.channel === GENERAL_ID) {
    for (const id of others(text)) enqueue({ agentId: id, channel: GENERAL_ID, triggerId: posted.id, root: job.root });
    return;
  }
  // A private chat: lines that start with @Teammate are hand-offs, copied to #general for that teammate.
  const handoff = text.split("\n").filter((l) => /^\s*[-*]?\s*@/.test(l) && others(l).length).join("\n").trim();
  if (!handoff) return;
  const relayed = await say(agent.id, GENERAL_ID, handoff);
  if (relayed) for (const id of others(handoff)) enqueue({ agentId: id, channel: GENERAL_ID, triggerId: relayed.id, root: job.root });
}
