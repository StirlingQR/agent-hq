import { promises as fs } from "node:fs";
import path from "node:path";
import { ASK_FIRST, CAN_USE, MODELS, OWNER_ID } from "@/lib/chat/agents";
import { addContact, getOwner, getTeam } from "@/lib/chat/contacts";
import { readJsonBody } from "@/lib/chat/http";

export const dynamic = "force-dynamic";

const EXTENSIONS = [".png", ".webp", ".jpg", ".jpeg", ".svg"];

/** A picture file you dropped into public/agents (named <id>.png and so on) wins over a picture-maker picture. */
async function photos(): Promise<Record<string, string>> {
  let files: string[] = [];
  try {
    files = await fs.readdir(path.join(process.cwd(), "public", "agents"));
  } catch {
    return {};
  }
  const out: Record<string, string> = {};
  for (const id of [OWNER_ID, ...getTeam().map((c) => c.id)]) {
    const match = files.find((f) => EXTENSIONS.some((ext) => f.toLowerCase() === `${id}${ext}`));
    if (!match) continue;
    // The file time in the address, so a replaced picture shows at once instead of an old cached one.
    const stat = await fs.stat(path.join(process.cwd(), "public", "agents", match)).catch(() => null);
    out[id] = `/agents/${match}?v=${Math.round(stat?.mtimeMs ?? 0)}`;
  }
  return out;
}

/** GET /api/chat/contacts: you, your team's contact cards, and the choices for "Add contact". */
export async function GET() {
  return Response.json({
    owner: getOwner(),
    contacts: getTeam(),
    photos: await photos(),
    options: { canUse: CAN_USE, askFirst: ASK_FIRST, models: MODELS },
  });
}

/** POST /api/chat/contacts: add a contact. */
export async function POST(request: Request) {
  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;
  const r = await addContact(parsed.body);
  if (!r.ok) return Response.json({ error: r.error }, { status: r.status });
  return Response.json({ contact: r.contact }, { status: 201 });
}
