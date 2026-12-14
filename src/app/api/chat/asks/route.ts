import { answerAsk, listAsks } from "@/lib/chat/asks";
import { readJsonBody } from "@/lib/chat/http";

export const dynamic = "force-dynamic";

/** GET /api/chat/asks: the open question boxes. */
export async function GET() {
  return Response.json({ asks: await listAsks() });
}

/** POST /api/chat/asks with { id, answer } to answer a question box, or { id, dismiss: true } to close it. */
export async function POST(request: Request) {
  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;
  const id = Number(parsed.body.id);
  if (!Number.isInteger(id) || id <= 0) return Response.json({ error: "Unknown question." }, { status: 400 });
  const answer = parsed.body.dismiss === true ? null : String(parsed.body.answer ?? "");
  const r = await answerAsk(id, answer);
  return Response.json(r.ok ? { ok: true } : { error: r.error }, { status: r.ok ? 200 : r.status });
}
