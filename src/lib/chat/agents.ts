import type { Picture } from "./picture";

/** Someone in the chat: you (the owner) or one of your agents. Safe to use in the browser and on the server. */
export type Member = {
  id: string;
  name: string;
  /** One-line job title shown in the sidebar and header. */
  role: string;
  /** Two-letter fallback shown when there is no picture. */
  initials: string;
  color: string;
  /** A picture made with the picture maker (optional). */
  picture?: Picture;
};

/** An agent's full contact card, as stored in data/contacts.json. */
export type Contact = Member & {
  /** The job, in plain words. This becomes the agent's instructions. */
  does: string;
  /** Ids from CAN_USE. */
  canUse: string[];
  /** Ids from ASK_FIRST. */
  asksFirst: string[];
  /** Id from MODELS. */
  model: string;
  addedAt?: string;
};

export type Channel = {
  id: string;
  /** "channel" is shared by everyone; "dm" is a private chat between you and one agent. */
  kind: "channel" | "dm";
  title: string;
  /** For a dm, the agent on the other end. */
  agentId?: string;
};

export type ChatMessage = {
  id: string;
  channel: string;
  /** Member id: "you" or an agent id. */
  author: string;
  text: string;
  /** Unix milliseconds. */
  at: number;
};

/** A question box: an agent's question with tap-to-answer buttons, shown in the chat it was asked in. */
export type ChatAsk = { id: number; owner: string; channel: string; question: string; options: string[]; at: number };

export const OWNER_ID = "you";
export const GENERAL_ID = "general";
export const MAX_TEXT_LENGTH = 8000;

export const DEFAULT_OWNER: Member = { id: OWNER_ID, name: "You", role: "Owner", initials: "ME", color: "#212529" };

/** What an agent may use. Each maps to Claude Code tools in runner.ts. Nothing else is ever switched on. */
export const CAN_USE: { id: string; label: string; hint: string }[] = [
  { id: "web", label: "Search the web and read web pages", hint: "Web search" },
  { id: "files", label: "Read and write files in its own folder", hint: "Its own files" },
];

/** Things an agent must ask you about first. The locked ones are always on. */
export const ASK_FIRST: { id: string; label: string; locked?: boolean }[] = [
  { id: "spend", label: "Spending money or signing up for anything", locked: true },
  { id: "public", label: "Posting or sending anything outside this chat" },
  { id: "customers", label: "Contacting a customer, supplier or anyone outside the team" },
  { id: "delete", label: "Deleting or overwriting a file" },
];

/** Friendly model names. The keys are the Claude Code model aliases passed to `claude --model`. */
export const MODELS: Record<string, string> = {
  sonnet: "Claude Sonnet (good all-rounder)",
  opus: "Claude Opus (deepest thinker, slower)",
  haiku: "Claude Haiku (fastest, for simple jobs)",
};

export const dmId = (agentId: string) => `dm-${agentId}`;

export function channelsFor(team: Member[]): Channel[] {
  return [
    { id: GENERAL_ID, kind: "channel", title: "general" },
    ...team.map((a): Channel => ({ id: dmId(a.id), kind: "dm", title: a.name, agentId: a.id })),
  ];
}

export function findChannel(team: Member[], id: string): Channel | undefined {
  return channelsFor(team).find((c) => c.id === id);
}

/** May `author` post in `channel`? You can post anywhere; an agent only in #general and its own chat with you. */
export function canPost(team: Member[], author: string, channel: string): boolean {
  const ch = findChannel(team, channel);
  if (!ch) return false;
  if (author === OWNER_ID) return true;
  if (!team.some((m) => m.id === author)) return false;
  return ch.kind === "channel" || ch.agentId === author;
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** The words that @-mention each agent: its name (spaces allowed, any case) and its id. Longest first. */
export function mentionWords(team: Member[]): { word: string; id: string }[] {
  const out: { word: string; id: string }[] = [];
  for (const m of team) {
    out.push({ word: m.name, id: m.id });
    if (m.id.toLowerCase() !== m.name.toLowerCase()) out.push({ word: m.id, id: m.id });
  }
  return out.sort((a, b) => b.word.length - a.word.length);
}

/** Ids of the agents @-mentioned in `text`, in the order they first appear. */
export function mentionedIds(text: string, team: Member[]): string[] {
  const words = mentionWords(team);
  if (!words.length) return [];
  const re = new RegExp(`@(${words.map((w) => escapeRe(w.word)).join("|")})(?![\\w-])`, "gi");
  const found: string[] = [];
  for (const m of String(text ?? "").matchAll(re)) {
    const hit = words.find((w) => w.word.toLowerCase() === m[1].toLowerCase());
    if (hit && !found.includes(hit.id)) found.push(hit.id);
  }
  return found;
}

/** Two letters for a name: "Rosa" -> "RO", "Inbox helper" -> "IH". */
export function initialsFor(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return (words[0] ?? "?").slice(0, 2).toUpperCase();
}
