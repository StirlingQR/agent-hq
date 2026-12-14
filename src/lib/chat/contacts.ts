import path from "node:path";
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { ASK_FIRST, CAN_USE, DEFAULT_OWNER, GENERAL_ID, MODELS, OWNER_ID, initialsFor, type Contact, type Member } from "./agents";
import { DEFAULT_PICTURE, cleanPicture, type Picture } from "./picture";
import { DATA_DIR, bus, withLock, writeJson } from "./data";

/** Your team, kept in data/contacts.json. Created from a small starter team the first time Agent HQ runs. Server only. */
export const CONTACTS_FILE = path.join(DATA_DIR, "contacts.json");

export type ContactsFile = { owner?: Partial<Pick<Member, "name" | "role" | "picture">>; contacts: Contact[] };

const COLOURS = ["#d9480f", "#2f9e44", "#1c7ed6", "#ae3ec9", "#0c8599", "#e8590c", "#5c7cfa", "#c2255c"];

const pic = (p: Partial<Picture>): Picture => ({ ...DEFAULT_PICTURE, ...p });

/** The starter team for a brand-new install. */
export function starterTeam(): ContactsFile {
  const now = new Date().toISOString();
  return {
    owner: { name: "You", role: "Owner", picture: pic({ bg: "#E4E4E0", hair: "short", shirt: "#495057" }) },
    contacts: [
      {
        id: "ada", name: "Ada", role: "Chief of Staff", initials: "AD", color: COLOURS[0],
        does: "Be my right hand. Turn what I ask for into clear next steps, hand each step to the right teammate with @name, check the work comes back, and give me short summaries.",
        canUse: ["files"], asksFirst: ["spend", "public", "customers"], model: "sonnet", addedAt: now,
        picture: pic({ type: "robot", bg: "#FDE2CC", extra: "headset", shirt: "#E8590C" }),
      },
      {
        id: "rosa", name: "Rosa", role: "Researcher", initials: "RO", color: COLOURS[1],
        does: "Find facts, prices, companies and contacts online. Always give the source link. Keep answers under 10 lines.",
        canUse: ["web"], asksFirst: ["spend", "public", "customers"], model: "sonnet", addedAt: now,
        picture: pic({ bg: "#CDEBE3", skin: "#C58C68", hair: "long", hairC: "#16181D", extra: "glasses", shirt: "#2F9E44" }),
      },
      {
        id: "theo", name: "Theo", role: "Writer", initials: "TH", color: COLOURS[2],
        does: "Write posts, emails and short articles in a friendly, plain voice with no jargon. Give me drafts to check; never post or send anything yourself.",
        canUse: ["files"], asksFirst: ["spend", "public", "customers"], model: "sonnet", addedAt: now,
        picture: pic({ bg: "#DCE3F7", skin: "#F2C9A8", hair: "short", hairC: "#B5532C", face: "grin", shirt: "#1C7ED6" }),
      },
    ],
  };
}

type Cache = { mtime: number; data: ContactsFile };
const g = globalThis as unknown as { __agentHqContacts?: Cache };

function clean(file: ContactsFile): ContactsFile {
  const seen = new Set<string>([OWNER_ID, GENERAL_ID]);
  const contacts: Contact[] = [];
  for (const c of Array.isArray(file.contacts) ? file.contacts : []) {
    if (!c || typeof c.id !== "string" || !/^[a-z0-9][a-z0-9-]{0,23}$/.test(c.id) || seen.has(c.id)) continue;
    seen.add(c.id);
    const name = String(c.name ?? c.id).slice(0, 30);
    contacts.push({
      id: c.id,
      name,
      role: String(c.role ?? "").slice(0, 60),
      initials: String(c.initials || initialsFor(name)).slice(0, 2),
      color: /^#[0-9a-f]{6}$/i.test(String(c.color)) ? c.color : COLOURS[contacts.length % COLOURS.length],
      picture: cleanPicture(c.picture),
      does: String(c.does ?? "").slice(0, 4000),
      canUse: (Array.isArray(c.canUse) ? c.canUse : []).filter((x) => CAN_USE.some((o) => o.id === x)),
      asksFirst: [...new Set([...ASK_FIRST.filter((a) => a.locked).map((a) => a.id), ...(Array.isArray(c.asksFirst) ? c.asksFirst : []).filter((x) => ASK_FIRST.some((o) => o.id === x))])],
      model: MODELS[c.model] ? c.model : "sonnet",
      addedAt: typeof c.addedAt === "string" ? c.addedAt : undefined,
    });
  }
  return { owner: file.owner, contacts };
}

/** The contacts file, read again whenever it changes on disk (for example after `npm run demo`). */
export function readContacts(): ContactsFile {
  let mtime = -1;
  try {
    mtime = statSync(CONTACTS_FILE).mtimeMs;
  } catch {
    // First run: write the starter team.
    const starter = starterTeam();
    mkdirSync(DATA_DIR, { recursive: true });
    writeFileSync(CONTACTS_FILE, JSON.stringify(starter, null, 2), "utf8");
    mtime = statSync(CONTACTS_FILE).mtimeMs;
  }
  if (g.__agentHqContacts && g.__agentHqContacts.mtime === mtime) return g.__agentHqContacts.data;
  let data: ContactsFile;
  try {
    data = clean(JSON.parse(readFileSync(CONTACTS_FILE, "utf8")) as ContactsFile);
  } catch {
    data = { contacts: [] };
  }
  g.__agentHqContacts = { mtime, data };
  return data;
}

export const getTeam = (): Contact[] => readContacts().contacts;

export function getOwner(): Member {
  const o = readContacts().owner ?? {};
  return {
    ...DEFAULT_OWNER,
    name: typeof o.name === "string" && o.name.trim() ? o.name.slice(0, 30) : DEFAULT_OWNER.name,
    role: typeof o.role === "string" && o.role.trim() ? o.role.slice(0, 60) : DEFAULT_OWNER.role,
    picture: cleanPicture(o.picture),
  };
}

function slug(name: string): string {
  return name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 20) || "agent";
}

export type AddResult = { ok: true; contact: Contact } | { ok: false; status: number; error: string };

type Fields = Pick<Contact, "name" | "role" | "does" | "canUse" | "asksFirst" | "model" | "picture">;

/** Checks the form fields (the same rules for adding and editing). `selfId` is the contact being edited, if any. */
function checkFields(input: unknown, file: ContactsFile, selfId?: string): { ok: true; fields: Fields } | { ok: false; status: number; error: string } {
  const b = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const name = String(b.name ?? "").trim().replace(/\s+/g, " ");
  const role = String(b.role ?? "").trim().replace(/\s+/g, " ");
  const job = String(b.job ?? b.does ?? "").trim();
  if (!/^[\p{L}\p{N}][\p{L}\p{N} .'-]{0,29}$/u.test(name)) return { ok: false, status: 400, error: "Give it a name of up to 30 letters or numbers (no @ or other symbols)." };
  if (!role || role.length > 60) return { ok: false, status: 400, error: "Give it a job title of up to 60 characters." };
  if (job.length < 10 || job.length > 4000) return { ok: false, status: 400, error: "Describe the job in at least a few words (10 to 4000 characters)." };
  const lower = name.toLowerCase();
  if (["you", "general", "everyone", "here", "channel"].includes(lower) || file.contacts.some((c) => c.id !== selfId && c.name.toLowerCase() === lower)) {
    return { ok: false, status: 409, error: `There is already someone called ${name}. Pick another name.` };
  }
  return {
    ok: true,
    fields: {
      name,
      role,
      does: job,
      picture: cleanPicture(b.picture) ?? DEFAULT_PICTURE,
      canUse: (Array.isArray(b.canUse) ? b.canUse : []).filter((x): x is string => CAN_USE.some((o) => o.id === x)),
      asksFirst: [...new Set([...ASK_FIRST.filter((a) => a.locked).map((a) => a.id), ...(Array.isArray(b.asksFirst) ? b.asksFirst : []).filter((x): x is string => ASK_FIRST.some((o) => o.id === x))])],
      model: typeof b.model === "string" && MODELS[b.model] ? b.model : "sonnet",
    },
  };
}

/** Adds a contact from the "Add contact" form. Everything is checked here; unknown ticks are dropped. */
export function addContact(input: unknown): Promise<AddResult> {
  return withLock("contacts", async () => {
    const file = readContacts();
    const checked = checkFields(input, file);
    if (!checked.ok) return checked;
    const { fields } = checked;
    const base = slug(fields.name);
    let id = base;
    for (let n = 2; [OWNER_ID, GENERAL_ID].includes(id) || file.contacts.some((c) => c.id === id); n++) id = `${base}-${n}`;
    const contact: Contact = { id, ...fields, initials: initialsFor(fields.name), color: COLOURS[file.contacts.length % COLOURS.length], addedAt: new Date().toISOString() };
    await writeJson(CONTACTS_FILE, { owner: file.owner, contacts: [...file.contacts, contact] });
    g.__agentHqContacts = undefined;
    bus.emit("contacts");
    return { ok: true, contact };
  });
}

/**
 * Edits a contact. It keeps its id, so its private chat, history, question boxes and folder stay the same; the next
 * time it runs, it gets the new instructions, ticks and model.
 */
export function updateContact(id: string, input: unknown): Promise<AddResult> {
  return withLock("contacts", async () => {
    const file = readContacts();
    const old = file.contacts.find((c) => c.id === id);
    if (!old) return { ok: false, status: 404, error: "That contact does not exist." };
    const checked = checkFields(input, file, id);
    if (!checked.ok) return checked;
    const contact: Contact = { ...old, ...checked.fields, initials: initialsFor(checked.fields.name) };
    await writeJson(CONTACTS_FILE, { owner: file.owner, contacts: file.contacts.map((c) => (c.id === id ? contact : c)) });
    g.__agentHqContacts = undefined;
    bus.emit("contacts");
    return { ok: true, contact };
  });
}
