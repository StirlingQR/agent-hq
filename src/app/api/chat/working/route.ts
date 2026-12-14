import { workingNow } from "@/lib/chat/runner";

export const dynamic = "force-dynamic";

/** GET /api/chat/working: which agents are thinking right now, and in which chat. */
export async function GET() {
  return Response.json({ working: workingNow() });
}
