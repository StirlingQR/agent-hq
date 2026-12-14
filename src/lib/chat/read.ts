import path from "node:path";
import { findChannel } from "./agents";
import { getTeam } from "./contacts";
import { DATA_DIR, bus, readJson, withLock, writeJson } from "./data";

/**
 * Which messages you have read, per chat (data/read.json), so every Agent HQ window on this computer agrees.
 * One number per chat: the time of the last message you have seen. It only ever moves forward. Server only.
 */
export type ReadMap = Record<string, number>;

const FILE = path.join(DATA_DIR, "read.json");

export async function getRead(): Promise<ReadMap> {
  const raw = await readJson<Record<string, unknown>>(FILE, {});
  const team = getTeam();
  return Object.fromEntries(
    Object.entries(raw).filter(([k, v]) => findChannel(team, k) && Number.isFinite(v)).map(([k, v]) => [k, Number(v)]),
  );
}

/** Moves a chat's read mark forward (never back). Returns the whole map. */
export function markRead(channel: unknown, at: unknown): Promise<{ ok: boolean; read: ReadMap; error?: string }> {
  return withLock("read", async () => {
    const read = await getRead();
    const id = typeof channel === "string" ? channel : "";
    const when = Math.min(Number(at), Date.now() + 60_000);
    if (!findChannel(getTeam(), id)) return { ok: false, read, error: "That chat does not exist." };
    if (!Number.isFinite(when) || when <= 0) return { ok: false, read, error: "No time given." };
    if ((read[id] ?? 0) >= when) return { ok: true, read };
    read[id] = when;
    await writeJson(FILE, read);
    bus.emit("read", { channel: id, at: when });
    return { ok: true, read };
  });
}

export function subscribeRead(listener: (r: { channel: string; at: number }) => void): () => void {
  bus.on("read", listener);
  return () => {
    bus.off("read", listener);
  };
}
