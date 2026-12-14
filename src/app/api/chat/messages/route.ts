import { OWNER_ID } from "@/lib/chat/agents";
import { readJsonBody } from "@/lib/chat/http";
import { listAllMessages, listMessages, postMessage } from "@/lib/chat/store";

export const dynamic = "force-dynamic";

/** GET /api/chat/messages?channel=general&limit=50 (leave out channel to get every chat). */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const channel = params.get("channel");
  const requested = Number(params.get("limit") ?? 100);
  const limit = Number.isFinite(requested) ? Math.min(Math.max(Math.trunc(requested), 1), 500) : 100;
  if (channel) return Response.json({ messages: await listMessages(channel, limit) });
  return Response.json({ channels: await listAllMessages(limit) });
}

/** POST /api/chat/messages with { channel, text }: a message from you. Agents only ever speak through the runner. */
export async function POST(request: Request) {
  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;
  const { channel, text, author } = parsed.body;
  if (author !== undefined && author !== OWNER_ID) {
    return Response.json({ error: "Only you can post here; agents reply on their own." }, { status: 403 });
  }
  const result = await postMessage({ channel, author: OWNER_ID, text });
  if (!result.ok) return Response.json({ error: result.error }, { status: result.status });
  return Response.json({ message: result.message }, { status: 201 });
}
