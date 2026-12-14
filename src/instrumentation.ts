/** Runs once when the server starts: switches on the agent runner (src/lib/chat/runner.ts). */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startRunner } = await import("./lib/chat/runner");
    startRunner();
  }
}
