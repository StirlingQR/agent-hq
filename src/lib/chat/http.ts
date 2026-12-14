/**
 * Every request that changes something must be JSON. Browsers have to ask permission first (a CORS preflight)
 * before sending JSON to another site, and this server never gives it, so other websites open in your browser
 * cannot post into your chat. Server only.
 */
export async function readJsonBody(request: Request): Promise<{ ok: true; body: Record<string, unknown> } | { ok: false; response: Response }> {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return { ok: false, response: Response.json({ error: "Content-Type must be application/json." }, { status: 415 }) };
  }
  try {
    const body = (await request.json()) as unknown;
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("not an object");
    return { ok: true, body: body as Record<string, unknown> };
  } catch {
    return { ok: false, response: Response.json({ error: "Invalid JSON body." }, { status: 400 }) };
  }
}
