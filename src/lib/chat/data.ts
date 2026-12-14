import path from "node:path";
import { promises as fs } from "node:fs";
import { EventEmitter } from "node:events";

/**
 * Where Agent HQ keeps everything: the data/ folder next to package.json. Nothing leaves your computer.
 *   data/contacts.json         your team
 *   data/chats/<chat>.jsonl    one file per chat, one message per line
 *   data/asks.json             open question boxes
 *   data/read.json             which messages you have read
 *   data/workspaces/<agent>/   each agent's own folder (the only place its file tools can reach)
 * Server only.
 */
export const DATA_DIR = path.resolve(/*turbopackIgnore: true*/ process.env.AGENT_HQ_DATA_DIR || path.join(process.cwd(), "data"));
export const CHATS_DIR = path.join(DATA_DIR, "chats");
export const WORKSPACES_DIR = path.join(DATA_DIR, "workspaces");

type Shared = { __agentHqBus?: EventEmitter; __agentHqLocks?: Map<string, Promise<unknown>> };
const g = globalThis as unknown as Shared;

/**
 * One event bus for the whole server process (route handlers and the agent runner may load separate copies of
 * these modules). Events: "message" (ChatMessage), "read", "asks", "working", "contacts".
 */
export const bus: EventEmitter = (g.__agentHqBus ??= new EventEmitter().setMaxListeners(0));

/** Runs `fn` after every earlier call with the same key has finished, so two writers never mix up one file. */
export function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const locks = (g.__agentHqLocks ??= new Map());
  const prev = locks.get(key) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  locks.set(key, next.catch(() => undefined));
  return next;
}

/** Writes a JSON file safely: to a temporary file first, then swapped in. */
export async function writeJson(file: string, value: unknown): Promise<void> {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(value, null, 2), "utf8");
  await fs.rename(tmp, file);
}

export async function readJson<T>(file: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await fs.readFile(file, "utf8")) as T;
  } catch {
    return fallback;
  }
}
