import { bus } from "@/lib/chat/data";
import { subscribe } from "@/lib/chat/store";
import { subscribeRead } from "@/lib/chat/read";
import type { Working } from "@/lib/chat/runner";

export const dynamic = "force-dynamic";

const PING_MS = 20_000;

/**
 * Server-sent events: every new message the moment it is posted, plus small nudges when read marks, question boxes,
 * the team or the "working on it" list change.
 */
export async function GET(request: Request) {
  const encoder = new TextEncoder();
  let cleanup = () => {};

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      const write = (chunk: string) => {
        if (!closed) controller.enqueue(encoder.encode(chunk));
      };
      const unsubscribe = subscribe((message) => write(`data: ${JSON.stringify(message)}\n\n`));
      const unsubscribeRead = subscribeRead((r) => write(`event: read\ndata: ${JSON.stringify(r)}\n\n`));
      const onAsks = () => write(`event: asks\ndata: {}\n\n`);
      const onContacts = () => write(`event: contacts\ndata: {}\n\n`);
      const onWorking = (w: Working[]) => write(`event: working\ndata: ${JSON.stringify({ working: w })}\n\n`);
      bus.on("asks", onAsks);
      bus.on("contacts", onContacts);
      bus.on("working", onWorking);
      const ping = setInterval(() => write(": ping\n\n"), PING_MS);

      cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(ping);
        unsubscribe();
        unsubscribeRead();
        bus.off("asks", onAsks);
        bus.off("contacts", onContacts);
        bus.off("working", onWorking);
        try {
          controller.close();
        } catch {
          // Already closed by the browser.
        }
      };
      request.signal.addEventListener("abort", cleanup);
      write(": connected\n\n");
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      Connection: "keep-alive",
    },
  });
}
