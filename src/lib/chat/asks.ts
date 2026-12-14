import path from "node:path";
import { GENERAL_ID, OWNER_ID, type ChatAsk } from "./agents";
import { getTeam } from "./contacts";
import { DATA_DIR, bus, readJson, withLock, writeJson } from "./data";
import { postMessage } from "./store";

/**
 * Question boxes. An agent writes a line like
 *   [ASK: Send the summary to the team now? | Yes | Not yet]
 * The line is taken out of its message and shown as a box with one button per answer. Tapping a button posts the
 * answer as your own message, which the agent then reads. Open boxes live in data/asks.json. Server only.
 */
const FILE = path.join(DATA_DIR, "asks.json");
type AsksFile = { nextId: number; asks: ChatAsk[] };

const ASK_LINE = /^[ \t]*\[ASK:\s*([^\]|\n]{3,300}?)\s*((?:\|\s*[^\]|\n]{1,60}?\s*){1,4})\]\s*$/gim;

/** Takes the [ASK: ...] lines out of an agent's reply (pure). */
export function parseAsks(text: string): { text: string; asks: { question: string; options: string[] }[] } {
  const asks: { question: string; options: string[] }[] = [];
  const rest = String(text ?? "").replace(ASK_LINE, (_line, q: string, opts: string) => {
    const options = opts.split("|").map((o) => o.trim()).filter(Boolean).slice(0, 4);
    if (options.length) asks.push({ question: q.trim(), options });
    return "";
  });
  return { text: rest.replace(/\n{3,}/g, "\n\n").trim(), asks };
}

async function load(): Promise<AsksFile> {
  const f = await readJson<AsksFile>(FILE, { nextId: 1, asks: [] });
  return { nextId: Number.isInteger(f.nextId) && f.nextId > 0 ? f.nextId : 1, asks: Array.isArray(f.asks) ? f.asks : [] };
}

/** Open question boxes for agents that are still on the team. */
export async function listAsks(): Promise<ChatAsk[]> {
  const team = getTeam();
  return (await load()).asks.filter((a) => team.some((m) => m.id === a.owner));
}

export function addAsks(owner: string, channel: string, list: { question: string; options: string[] }[]): Promise<ChatAsk[]> {
  if (!list.length) return Promise.resolve([]);
  return withLock("asks", async () => {
    const f = await load();
    const added = list.map((q): ChatAsk => ({ id: f.nextId++, owner, channel, question: q.question, options: q.options, at: Date.now() }));
    f.asks.push(...added);
    await writeJson(FILE, f);
    bus.emit("asks");
    return added;
  });
}

export type AnswerResult = { ok: true } | { ok: false; status: number; error: string };

/** Answers (or, with `answer` null, just closes) a question box. The answer is posted as your own message. */
export function answerAsk(id: number, answer: string | null): Promise<AnswerResult> {
  return withLock("asks", async () => {
    const f = await load();
    const ask = f.asks.find((a) => a.id === id);
    if (!ask) return { ok: false, status: 404, error: "That question has already been answered." };
    if (answer !== null && !ask.options.includes(answer)) return { ok: false, status: 400, error: "That is not one of the answers." };
    if (answer !== null) {
      const agent = getTeam().find((m) => m.id === ask.owner);
      // In #general the answer names the agent, so it is the one that picks it up.
      const who = ask.channel === GENERAL_ID && agent ? `@${agent.name} ` : "";
      const posted = await postMessage({ channel: ask.channel, author: OWNER_ID, text: `> ${ask.question}\n\n${who}**${answer}**` });
      if (!posted.ok) return { ok: false, status: posted.status, error: posted.error };
    }
    f.asks = f.asks.filter((a) => a.id !== id);
    await writeJson(FILE, f);
    bus.emit("asks");
    return { ok: true };
  });
}
