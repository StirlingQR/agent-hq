"use client";

import { RichText, plainText } from "./RichText";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  DEFAULT_OWNER,
  GENERAL_ID,
  OWNER_ID,
  channelsFor,
  dmId,
  mentionWords,
  type ChatAsk,
  type ChatMessage,
  type Contact,
  type Member,
} from "@/lib/chat/agents";
import { pictureUrl } from "@/lib/chat/picture";
import { Avatar } from "./Avatar";
import { ContactPanel } from "./ContactPanel";
import { AskBox } from "./AskBox";
import { AddContact, type AddOptions } from "./AddContact";

const READ_KEY = "agent-hq.lastRead.v1";
const GROUP_GAP_MS = 5 * 60 * 1000;

type ByChannel = Record<string, ChatMessage[]>;
type ReadMap = Record<string, number>;
type Working = { agentId: string; channel: string; since: number };
type ContactsReply = { owner: Member; contacts: Contact[]; photos: Record<string, string>; options: AddOptions };

function loadReadMap(): ReadMap {
  try {
    return JSON.parse(window.localStorage.getItem(READ_KEY) ?? "{}") as ReadMap;
  } catch {
    return {};
  }
}

function addMessage(prev: ByChannel, message: ChatMessage): ByChannel {
  const list = prev[message.channel] ?? [];
  if (list.some((m) => m.id === message.id)) return prev;
  return { ...prev, [message.channel]: [...list, message].sort((a, b) => a.at - b.at) };
}

const timeOf = (at: number) => new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const dayOf = (at: number) => new Date(at).toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" });

/** /chat?channel=dm-rosa opens Agent HQ straight on one chat. */
function initialChannel(): string {
  try {
    return new URLSearchParams(window.location.search).get("channel") || GENERAL_ID;
  } catch {
    return GENERAL_ID;
  }
}

function ChatInner() {
  const [owner, setOwner] = useState<Member>(DEFAULT_OWNER);
  const [team, setTeam] = useState<Contact[]>([]);
  const [teamLoaded, setTeamLoaded] = useState(false);
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [addOptions, setAddOptions] = useState<AddOptions | null>(null);
  const [byChannel, setByChannel] = useState<ByChannel>({});
  const [wanted, setActive] = useState(initialChannel);
  const [lastRead, setLastRead] = useState<ReadMap>(loadReadMap);
  const [connected, setConnected] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState<Working[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [asks, setAsks] = useState<ChatAsk[]>([]);
  const [askProblem, setAskProblem] = useState<Record<number, string>>({});
  const askBusy = useRef<Set<number>>(new Set());
  const [askNote, setAskNote] = useState("");
  const [panelOpen, setPanelOpen] = useState(() => typeof window !== "undefined" && window.innerWidth >= 1200);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Contact | null>(null);
  const boxRef = useRef<HTMLTextAreaElement | null>(null);
  const activeRef = useRef(wanted);
  const endRef = useRef<HTMLDivElement | null>(null);
  // A chat opens at its first unread message. newFrom = the read mark the chat had when it was opened.
  const [newFrom, setNewFrom] = useState<{ channel: string; since: number } | null>(null);
  const jumpRef = useRef<string | null>(null);
  const newLineRef = useRef<HTMLDivElement | null>(null);
  const nearBottomRef = useRef(true);
  const lastReadRef = useRef<ReadMap>(lastRead);
  const startReadRef = useRef<ReadMap>(lastRead);
  const firstLoadRef = useRef(true);
  useEffect(() => { lastReadRef.current = lastRead; }, [lastRead]);

  const channels = useMemo(() => channelsFor(team), [team]);
  // An unknown chat in the link (or an agent that is gone): show #general instead.
  const active = teamLoaded && !channels.some((c) => c.id === wanted) ? GENERAL_ID : wanted;
  const pictures = useMemo(() => {
    const out: Record<string, string> = {};
    for (const m of [owner, ...team]) {
      const src = photos[m.id] ?? (m.picture ? pictureUrl(m.picture) : undefined);
      if (src) out[m.id] = src;
    }
    return out;
  }, [owner, team, photos]);
  const memberById = useCallback((id: string): Member | undefined => (id === OWNER_ID ? owner : team.find((a) => a.id === id)), [owner, team]);
  const mentionList = useMemo(() => mentionWords(team).map((w) => w.word), [team]);

  /** Remember where the unread messages start in a chat that is being opened, before it is marked read. */
  function beginOpen(id: string) {
    const since = lastReadRef.current[id];
    setNewFrom(since === undefined ? null : { channel: id, since });
    jumpRef.current = id;
  }

  function markRead(channel: string, time?: number) {
    const at = time ?? Date.now();
    setLastRead((prev) => {
      if ((prev[channel] ?? 0) >= at) return prev;
      const next = { ...prev, [channel]: at };
      window.localStorage.setItem(READ_KEY, JSON.stringify(next));
      return next;
    });
    // The server keeps the later of the two, so other Agent HQ windows agree.
    void fetch("/api/chat/read", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ channel, at }) }).catch(() => {});
  }

  /** Read marks from another window: they only ever move forward. */
  function mergeRead(from: ReadMap) {
    setLastRead((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const [id, at] of Object.entries(from)) {
        if (Number.isFinite(at) && (next[id] === undefined || at > next[id])) {
          next[id] = at;
          changed = true;
        }
      }
      if (changed) window.localStorage.setItem(READ_KEY, JSON.stringify(next));
      return changed ? next : prev;
    });
  }

  const loadContacts = useCallback(async () => {
    try {
      const j = (await (await fetch("/api/chat/contacts", { cache: "no-store" })).json()) as ContactsReply;
      setOwner(j.owner ?? DEFAULT_OWNER);
      setTeam(Array.isArray(j.contacts) ? j.contacts : []);
      setPhotos(j.photos ?? {});
      setAddOptions(j.options ?? null);
      setTeamLoaded(true);
    } catch {
      /* the server may be restarting: try again on the next round */
    }
  }, []);

  const loadAsks = useCallback(async () => {
    try {
      const j = (await (await fetch("/api/chat/asks", { cache: "no-store" })).json()) as { asks?: ChatAsk[] };
      if (Array.isArray(j.asks)) setAsks(j.asks.filter((a) => !askBusy.current.has(a.id)));
    } catch {
      /* keep the last list */
    }
  }, []);

  function answerAsk(a: ChatAsk, answer: string | null) {
    askBusy.current.add(a.id);
    setAsks((prev) => prev.filter((x) => x.id !== a.id));
    setAskProblem((p) => { const n = { ...p }; delete n[a.id]; return n; });
    const body = answer === null ? { id: a.id, dismiss: true } : { id: a.id, answer };
    void fetch("/api/chat/asks", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
      .then(async (r) => {
        const j = (await r.json().catch(() => ({}))) as { error?: string };
        askBusy.current.delete(a.id);
        if (!r.ok) throw new Error(j.error || "Your answer did not go through.");
        setAskNote(answer === null ? "Question closed" : `Answered: ${answer}`);
      })
      .catch((e: unknown) => {
        askBusy.current.delete(a.id);
        setAskProblem((p) => ({ ...p, [a.id]: e instanceof Error ? e.message : "Your answer did not go through." }));
        setAskNote("Your answer did not go through");
        void loadAsks();
      });
  }

  useEffect(() => {
    const first = window.setTimeout(() => { void loadContacts(); void loadAsks(); }, 0);
    const c = window.setInterval(() => void loadContacts(), 60_000);
    const k = window.setInterval(() => void loadAsks(), 15_000);
    return () => { window.clearTimeout(first); window.clearInterval(c); window.clearInterval(k); };
  }, [loadContacts, loadAsks]);

  // "Working on it": pushed by the server the moment it changes, and asked for every 5 seconds as a back-up.
  useEffect(() => {
    let stop = false;
    const look = async () => {
      try {
        const j = (await (await fetch("/api/chat/working", { cache: "no-store" })).json()) as { working?: Working[] };
        if (!stop) setWorking(Array.isArray(j.working) ? j.working : []);
      } catch { /* keep the last answer */ }
      if (!stop) setNow(Date.now());
    };
    void look();
    const t = window.setInterval(look, 5000);
    return () => { stop = true; window.clearInterval(t); };
  }, []);

  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  // Pop-up alerts when an agent replies while you are looking at something else.
  const [alerts, setAlerts] = useState<NotificationPermission | "none">(() =>
    typeof Notification === "undefined" ? "none" : Notification.permission,
  );
  const notifyRef = useRef<(m: ChatMessage) => void>(() => {});
  useEffect(() => {
    notifyRef.current = (message: ChatMessage) => {
      if (message.author === OWNER_ID || typeof Notification === "undefined" || Notification.permission !== "granted") return;
      const who = memberById(message.author)?.name ?? message.author;
      const where = message.channel === GENERAL_ID ? " in #general" : "";
      const body = plainText(message.text);
      const n = new Notification(`${who}${where}`, {
        body: body.length > 160 ? body.slice(0, 157) + "…" : body,
        icon: "/agent-hq-192.png",
        tag: message.id,
      });
      n.onclick = () => {
        window.focus();
        beginOpen(message.channel);
        setActive(message.channel);
        markRead(message.channel);
        n.close();
      };
    };
  });
  async function turnOnAlerts() {
    if (typeof Notification === "undefined") return;
    setAlerts(await Notification.requestPermission());
  }

  useEffect(() => {
    let cancelled = false;

    const loadAll = async () => {
      try {
        const res = await fetch("/api/chat/messages?limit=200", { cache: "no-store" });
        const data = (await res.json()) as { channels: ByChannel };
        if (cancelled) return;
        setByChannel(data.channels);
        let sharedRead: ReadMap = {};
        try {
          const shared = (await (await fetch("/api/chat/read", { cache: "no-store" })).json()) as { read?: ReadMap };
          if (!cancelled && shared.read) { sharedRead = shared.read; mergeRead(shared.read); }
        } catch {
          // The read marks catch up on the next connect.
        }
        // The chat open when Agent HQ starts: jump to its first unread message.
        if (!cancelled && firstLoadRef.current) {
          firstLoadRef.current = false;
          const id = activeRef.current;
          const marks = [startReadRef.current[id], sharedRead[id]].filter((x): x is number => Number.isFinite(x));
          if (marks.length) {
            setNewFrom({ channel: id, since: Math.max(...marks) });
            jumpRef.current = id;
          }
        }
        // First visit: treat the existing history as already read.
        setLastRead((prev) => {
          const next = { ...prev };
          let changed = false;
          for (const [id, list] of Object.entries(data.channels)) {
            if (next[id] === undefined) {
              next[id] = list.length > 0 ? list[list.length - 1].at : Date.now();
              changed = true;
            }
          }
          if (changed) window.localStorage.setItem(READ_KEY, JSON.stringify(next));
          return changed ? next : prev;
        });
      } catch {
        // The stream's reconnect will try again.
      }
    };

    const source = new EventSource("/api/chat/stream");
    source.onopen = () => {
      setConnected(true);
      void loadAll(); // also fills any gap after a dropped connection
    };
    source.onerror = () => setConnected(false);
    source.addEventListener("read", (event) => {
      try {
        const r = JSON.parse((event as MessageEvent).data) as { channel: string; at: number };
        mergeRead({ [r.channel]: r.at });
      } catch {
        // ignore a damaged event
      }
    });
    source.addEventListener("asks", () => void loadAsks());
    source.addEventListener("contacts", () => { void loadContacts().then(loadAll); });
    source.addEventListener("working", (event) => {
      try {
        const j = JSON.parse((event as MessageEvent).data) as { working?: Working[] };
        setWorking(Array.isArray(j.working) ? j.working : []);
        setNow(Date.now());
      } catch {
        // ignore a damaged event
      }
    });
    source.onmessage = (event) => {
      const message = JSON.parse(event.data) as ChatMessage;
      setByChannel((prev) => addMessage(prev, message));
      const looking = message.channel === activeRef.current && document.visibilityState === "visible" && document.hasFocus();
      if (looking) markRead(message.channel, message.at);
      else notifyRef.current(message);
    };

    const onVisible = () => {
      if (document.visibilityState === "visible" && document.hasFocus()) markRead(activeRef.current);
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);

    return () => {
      cancelled = true;
      source.close();
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [loadAsks, loadContacts]);

  const unread = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const channel of channels) {
      const since = lastRead[channel.id] ?? Number.MAX_SAFE_INTEGER;
      counts[channel.id] = (byChannel[channel.id] ?? []).filter((m) => m.author !== OWNER_ID && m.at > since).length;
    }
    return counts;
  }, [byChannel, lastRead, channels]);

  const totalUnread = Object.entries(unread).reduce((sum, [id, n]) => sum + (id === active ? 0 : n), 0);

  useEffect(() => {
    document.title = totalUnread > 0 ? `(${totalUnread}) Agent HQ` : "Agent HQ";
  }, [totalUnread]);

  const messages = byChannel[active] ?? [];
  const firstNew = newFrom && newFrom.channel === active
    ? messages.findIndex((m) => m.author !== OWNER_ID && m.at > newFrom.since) : -1;
  const newCount = firstNew < 0 ? 0 : messages.slice(firstNew).filter((m) => m.author !== OWNER_ID).length;
  useEffect(() => {
    if (jumpRef.current === active && messages.length) {
      jumpRef.current = null;
      if (newLineRef.current) newLineRef.current.scrollIntoView({ block: "start" });
      else endRef.current?.scrollIntoView({ block: "end" });
      return;
    }
    // A new message: follow it down only when already at the bottom, or when it is your own.
    if (nearBottomRef.current || messages[messages.length - 1]?.author === OWNER_ID) endRef.current?.scrollIntoView({ block: "end" });
  }, [active, messages.length, newFrom]); // eslint-disable-line react-hooks/exhaustive-deps

  function openChannel(id: string) {
    beginOpen(id);
    setActive(id);
    markRead(id);
    setError(null);
  }

  async function send() {
    const text = draft.trim();
    if (!text) return;
    setDraft("");
    setError(null);
    try {
      const res = await fetch("/api/chat/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel: active, text }),
      });
      const data = (await res.json()) as { message?: ChatMessage; error?: string };
      if (!res.ok || !data.message) throw new Error(data.error ?? "Could not send.");
      const sent = data.message;
      setByChannel((prev) => addMessage(prev, sent));
      markRead(active, sent.at);
    } catch (e) {
      setDraft(text);
      setError(e instanceof Error ? e.message : "Could not send.");
    }
  }

  const channel = channels.find((c) => c.id === active);
  const dmAgent = channel?.agentId ? team.find((a) => a.id === channel.agentId) : undefined;
  // Question boxes: shown in the chat they were asked in.
  const asksHere = asks.filter((a) => a.channel === active);
  const askCount = (id: string) => asks.filter((a) => a.owner === id).length;
  // Under the last message: who is working on a reply here, or (just after you send, before the job starts) a note.
  const busyHere = working.filter((w) => w.channel === active).map((w) => memberById(w.agentId)).filter((m): m is Member => !!m);
  const lastMsg = messages[messages.length - 1];
  const justSent = !busyHere.length && !!dmAgent && lastMsg?.author === OWNER_ID && now - lastMsg.at < 20_000;
  const typingLine = busyHere.length
    ? `${busyHere.map((m) => m.name).join(", ")} ${busyHere.length > 1 ? "are" : "is"} working on it…`
    : justSent ? `Sent. ${dmAgent!.name} will pick it up in a moment…` : "";
  useEffect(() => {
    if (typingLine && nearBottomRef.current) endRef.current?.scrollIntoView({ block: "end" });
  }, [typingLine]);

  const exampleMentions = team.slice(0, 2).map((a) => `@${a.name}`).join(" or ") || "@Name";

  const sidebarRow = (id: string, title: string, member: Member | undefined, subtitle?: string) => {
    const list = byChannel[id] ?? [];
    const last = list[list.length - 1];
    const count = id === active ? 0 : unread[id] ?? 0;
    const thinking = member && working.some((w) => w.agentId === member.id);
    return (
      <li key={id}>
        <button
          type="button"
          onClick={() => openChannel(id)}
          className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left ${id === active ? "bg-white/15" : "hover:bg-white/10"}`}
        >
          {member ? (
            <Avatar member={member} src={pictures[member.id]} size={46} />
          ) : (
            <span className="flex size-[46px] shrink-0 items-center justify-center rounded-lg bg-white/10 text-lg">#</span>
          )}
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline justify-between gap-2">
              <span className={`truncate text-sm ${count > 0 ? "font-bold text-white" : "font-medium text-white/90"}`}>{title}</span>
              {last && <span className="shrink-0 text-[11px] text-white/40">{timeOf(last.at)}</span>}
            </span>
            <span className={`block truncate text-xs ${thinking ? "font-medium text-emerald-400" : "text-white/50"}`}>
              {thinking ? "working on it…" : last ? `${last.author === OWNER_ID ? "You: " : ""}${plainText(last.text)}` : (subtitle ?? "No messages yet")}
            </span>
          </span>
          {count > 0 && (
            <span className="shrink-0 rounded-full bg-red-500 px-1.5 py-0.5 text-[11px] font-bold leading-none text-white">{count}</span>
          )}
          {member && askCount(member.id) > 0 && (
            <span title={`${askCount(member.id)} question${askCount(member.id) === 1 ? "" : "s"} for you`} className="shrink-0 rounded-full bg-amber-500 px-1.5 py-0.5 text-[11px] font-bold leading-none text-white">
              {askCount(member.id)} ?
            </span>
          )}
        </button>
      </li>
    );
  };

  return (
    <div className="flex h-dvh bg-white text-neutral-900">
      <aside className="flex w-80 shrink-0 flex-col bg-[#1a1d21] text-white">
        <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-4">
          <h1 className="text-lg font-bold">Agent HQ</h1>
          {(alerts === "default" || alerts === "denied") && (
            <button
              type="button"
              onClick={() => void turnOnAlerts()}
              title={alerts === "denied" ? "Alerts are blocked: click the icon at the left of the address bar to allow them" : "Show a pop-up when someone replies"}
              className="rounded-md bg-emerald-600 px-2 py-1 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              {alerts === "denied" ? "Alerts blocked" : "Turn on alerts"}
            </button>
          )}
          <span className={`flex items-center gap-1.5 text-xs ${connected ? "text-emerald-400" : "text-amber-400"}`} title={connected ? "Live" : "Reconnecting…"}>
            <span className={`size-2 rounded-full ${connected ? "bg-emerald-400" : "animate-pulse bg-amber-400"}`} />
            {connected ? "Live" : "Reconnecting"}
          </span>
        </div>
        <nav className="flex-1 space-y-4 overflow-y-auto p-2">
          <section>
            <h2 className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-white/40">Channels</h2>
            <ul>{sidebarRow(GENERAL_ID, "general", undefined, "Everyone")}</ul>
          </section>
          <section>
            <div className="flex items-center justify-between px-3 pb-1">
              <h2 className="text-[11px] font-semibold uppercase tracking-wider text-white/40">Team</h2>
              <button type="button" onClick={() => { setAdding(true); void loadContacts(); }} className="flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-1 text-xs font-semibold text-white hover:bg-emerald-500">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden><path d="M12 5v14M5 12h14" /></svg>
                Add contact
              </button>
            </div>
            <ul className="space-y-0.5">{team.map((a) => sidebarRow(dmId(a.id), a.name, a, a.role))}</ul>
            {teamLoaded && team.length === 0 && <p className="px-3 py-2 text-xs text-white/50">No one yet. Click Add contact to make your first agent.</p>}
          </section>
        </nav>
        <div className="flex items-center gap-2 border-t border-white/10 px-4 py-3 text-xs text-white/50">
          <Avatar member={owner} src={pictures[owner.id]} size={28} />
          <span className="truncate">{owner.name} · {owner.role}</span>
        </div>
      </aside>

      <section className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b border-neutral-200 px-5 py-3">
          {dmAgent ? (
            <>
              <Avatar member={dmAgent} src={pictures[dmAgent.id]} size={36} />
              <div>
                <h2 className="font-semibold leading-tight">{dmAgent.name}</h2>
                <p className={`text-xs ${busyHere.length ? "font-medium text-green-600" : "text-neutral-500"}`}>{busyHere.length ? "typing…" : dmAgent.role}</p>
              </div>
              <button type="button" onClick={() => setPanelOpen(!panelOpen)} aria-pressed={panelOpen} className={`ml-auto rounded-lg border px-3 py-1.5 text-sm font-medium ${panelOpen ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300 text-neutral-700 hover:bg-neutral-100"}`}>
                Contact info
              </button>
            </>
          ) : (
            <>
              <h2 className="font-semibold"># general</h2>
              <div className="ml-auto flex -space-x-2">
                {team.map((a) => (
                  <span key={a.id} title={`${a.name}: ${a.role}`} className="rounded-full ring-2 ring-white">
                    <Avatar member={a} src={pictures[a.id]} size={28} />
                  </span>
                ))}
              </div>
            </>
          )}
        </header>

        <div
          className="flex-1 overflow-y-auto bg-[#efeae2] px-5 py-4"
          onScroll={(e) => {
            const b = e.currentTarget;
            nearBottomRef.current = b.scrollHeight - b.scrollTop - b.clientHeight < 120;
          }}
        >
          {messages.length === 0 && (
            <p className="mt-16 text-center text-sm text-neutral-500">
              {dmAgent
                ? `Nothing here yet. Say hello to ${dmAgent.name}: only you and ${dmAgent.name} can see this chat.`
                : `Nothing here yet. Everyone can see #general. Mention someone with ${exampleMentions} to give them a job.`}
            </p>
          )}
          {messages.map((m, i) => {
            const prev = messages[i - 1];
            const member = memberById(m.author);
            const mine = m.author === OWNER_ID;
            const newDay = !prev || dayOf(prev.at) !== dayOf(m.at);
            const grouped = !newDay && prev?.author === m.author && m.at - prev.at < GROUP_GAP_MS;
            const showName = !mine && !grouped && (!dmAgent || dmAgent.id !== m.author);
            return (
              <div key={m.id}>
                {i === firstNew && (
                  <div ref={newLineRef} className="my-4 flex scroll-mt-4 items-center gap-3 text-xs font-semibold text-[#008069]">
                    <span className="h-px flex-1 bg-[#008069]/40" />
                    {newCount} unread message{newCount === 1 ? "" : "s"}
                    <span className="h-px flex-1 bg-[#008069]/40" />
                  </div>
                )}
                {newDay && (
                  <div className="my-4 flex justify-center">
                    <span className="rounded-lg bg-white/90 px-3 py-1 text-xs text-neutral-500 shadow-sm">{dayOf(m.at)}</span>
                  </div>
                )}
                <div className={`flex items-end gap-2 ${mine ? "justify-end" : "justify-start"} ${grouped ? "mt-1" : "mt-3"}`}>
                  {!mine && (
                    <div className="w-9 shrink-0 self-start">
                      {!grouped && member && <Avatar member={member} src={pictures[member.id]} size={36} />}
                    </div>
                  )}
                  <div className={`relative min-w-0 max-w-[75%] rounded-2xl px-3 pb-1.5 pt-2 shadow-sm ${mine ? "bg-[#d9fdd3]" : "bg-white"} ${!grouped ? (mine ? "rounded-tr-sm" : "rounded-tl-sm") : ""}`}>
                    {showName && (
                      <div className="mb-0.5 text-[13px] font-semibold" style={{ color: member?.color }}>
                        {member?.name ?? m.author}
                        {member && member.id !== OWNER_ID && <span className="ml-1.5 font-normal text-neutral-400">{member.role}</span>}
                      </div>
                    )}
                    <RichText text={m.text} mentionIds={mentionList} />
                    <div className="mt-0.5 text-right text-[11px] leading-none text-neutral-500">{timeOf(m.at)}</div>
                  </div>
                </div>
              </div>
            );
          })}
          {asksHere.length > 0 && (
            <div className="mt-5">
              <div className="flex justify-center">
                <span className="rounded-lg bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900 shadow-sm">
                  {asksHere.length === 1 ? "1 question for you" : `${asksHere.length} questions for you`}
                </span>
              </div>
              {asksHere.map((a) => (
                <AskBox
                  key={a.id}
                  ask={a}
                  from={dmAgent ? undefined : memberById(a.owner)?.name}
                  problem={askProblem[a.id]}
                  onAnswer={(answer) => answerAsk(a, answer)}
                  onDismiss={() => answerAsk(a, null)}
                />
              ))}
            </div>
          )}
          {askNote && (
            <div className="mt-3 flex justify-center">
              <button type="button" onClick={() => setAskNote("")} className="rounded-lg bg-white/90 px-3 py-1 text-xs text-neutral-600 shadow-sm" title="Hide">
                {askNote}
              </button>
            </div>
          )}
          {typingLine && (
            <div className="mt-3 flex items-end gap-2">
              <div className="w-9 shrink-0">{busyHere[0] && <Avatar member={busyHere[0]} src={pictures[busyHere[0].id]} size={36} />}</div>
              <div className="flex items-center gap-2 rounded-2xl rounded-tl-sm bg-white px-3 py-2 text-sm text-neutral-600 shadow-sm" role="status" aria-live="polite">
                {busyHere.length > 0 && (
                  <span className="flex gap-1" aria-hidden>
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-neutral-400 [animation-delay:-0.3s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-neutral-400 [animation-delay:-0.15s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-neutral-400" />
                  </span>
                )}
                <span>{typingLine}</span>
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {error && (
          <div role="alert" className="mx-5 mb-2 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
        )}

        <form
          className="border-t border-neutral-200 p-4"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          <div className="flex items-end gap-2 rounded-xl border border-neutral-300 p-2 focus-within:border-neutral-900">
            <textarea
              ref={boxRef}
              autoFocus
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void send();
                }
              }}
              rows={2}
              placeholder={dmAgent ? `Message ${dmAgent.name}` : `Message #general (use ${exampleMentions} to give someone a job)`}
              className="max-h-40 min-h-[2.75rem] flex-1 resize-none bg-transparent px-2 py-1 text-[15px] outline-none"
            />
            <button type="submit" disabled={!draft.trim()} className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-30">
              Send
            </button>
          </div>
          <p className="mt-1.5 text-xs text-neutral-400">Enter to send, Shift+Enter for a new line.</p>
        </form>
      </section>
      {dmAgent && panelOpen && <ContactPanel contact={dmAgent} src={pictures[dmAgent.id]} onClose={() => setPanelOpen(false)} onEdit={() => setEditing(dmAgent)} />}
      {editing && (
        <AddContact
          key={editing.id}
          edit={editing}
          options={addOptions}
          taken={team.map((t) => t.name)}
          onClose={() => setEditing(null)}
          onAdded={() => {
            setEditing(null);
            void loadContacts();
          }}
        />
      )}
      {adding && (
        <AddContact
          options={addOptions}
          taken={team.map((t) => t.name)}
          onClose={() => setAdding(false)}
          onAdded={(id) => {
            setAdding(false);
            void loadContacts().then(() => openChannel(dmId(id)));
          }}
        />
      )}
    </div>
  );
}

const subscribe = () => () => {};

/** Renders only in the browser so saved read-state can be loaded without a hydration mismatch. */
export function ChatApp() {
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  return mounted ? <ChatInner /> : null;
}
