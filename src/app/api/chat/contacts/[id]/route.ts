import { updateContact } from "@/lib/chat/contacts";
import { readJsonBody } from "@/lib/chat/http";

export const dynamic = "force-dynamic";

/**
 * POST /api/chat/contacts/<id>: edit a contact with the same fields as "Add contact". It keeps its id, chat and
 * history; the new name, job, ticks, model and picture apply from its next reply.
 */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;
  const { id } = await ctx.params;
  const r = await updateContact(String(id), parsed.body);
  if (!r.ok) return Response.json({ error: r.error }, { status: r.status });
  return Response.json({ contact: r.contact });
}
