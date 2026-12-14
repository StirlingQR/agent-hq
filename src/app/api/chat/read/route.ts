import { readJsonBody } from "@/lib/chat/http";
import { getRead, markRead } from "@/lib/chat/read";

export const dynamic = "force-dynamic";

/** GET /api/chat/read: { read: { chat id: time of the last message you have seen } }. */
export async function GET() {
  return Response.json({ read: await getRead() });
}

/** POST /api/chat/read with { channel, at }: that chat is read up to that time (it never moves back). */
export async function POST(request: Request) {
  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;
  const r = await markRead(parsed.body.channel, parsed.body.at);
  return Response.json(r.ok ? { read: r.read } : { error: r.error }, { status: r.ok ? 200 : 400 });
}
