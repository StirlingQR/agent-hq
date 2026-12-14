import { promises as fs } from "node:fs";
import path from "node:path";
import { MAX_TEXT_LENGTH, canPost, channelsFor, findChannel, type ChatMessage } from "./agents";
import { getTeam } from "./contacts";
import { CHATS_DIR, bus, withLock } from "./data";

/** One JSON-lines file per chat (data/chats/<chat>.jsonl), so the history survives restarts and is easy to read. */
const fileFor = (channel: string) => path.join(CHATS_DIR, `${channel}.jsonl`);

export type PostResult = { ok: true; message: ChatMessage } | { ok: false; status: number; error: string };

export async function postMessage(input: { channel: unknown; author: unknown; text: unknown }): Promise<PostResult> {
  const { channel, author, text } = input;
  const team = getTeam();
  if (typeof channel !== "string" || !findChannel(team, channel)) {
    return { ok: false, status: 400, error: "That chat does not exist." };
  }
  if (typeof author !== "string" || !canPost(team, author, channel)) {
    return { ok: false, status: 403, error: "That author cannot post in this chat." };
  }
  if (typeof text !== "string" || text.trim() === "") {
    return { ok: false, status: 400, error: "The message is empty." };
  }
  const body = text.trim().slice(0, MAX_TEXT_LENGTH);

  const message: ChatMessage = {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    channel,
    author,
    text: body,
    at: Date.now(),
  };
  await withLock(`chat:${channel}`, async () => {
    await fs.mkdir(CHATS_DIR, { recursive: true });
    await fs.appendFile(fileFor(channel), `${JSON.stringify(message)}\n`, "utf8");
  });
  bus.emit("message", message);
  return { ok: true, message };
}

export async function listMessages(channel: string, limit = 100): Promise<ChatMessage[]> {
  if (!findChannel(getTeam(), channel)) return [];
  let raw: string;
  try {
    raw = await fs.readFile(fileFor(channel), "utf8");
  } catch {
    return [];
  }
  const messages: ChatMessage[] = [];
  for (const line of raw.split("\n")) {
    if (!line.trim()) continue;
    try {
      messages.push(JSON.parse(line) as ChatMessage);
    } catch {
      // Skip a damaged line rather than failing the whole chat.
    }
  }
  return messages.slice(-limit);
}

export async function listAllMessages(limit = 100): Promise<Record<string, ChatMessage[]>> {
  const channels = channelsFor(getTeam());
  const entries = await Promise.all(channels.map(async (c) => [c.id, await listMessages(c.id, limit)] as const));
  return Object.fromEntries(entries);
}

/** Calls `listener` for every new message until the returned function is called. */
export function subscribe(listener: (message: ChatMessage) => void): () => void {
  bus.on("message", listener);
  return () => {
    bus.off("message", listener);
  };
}
