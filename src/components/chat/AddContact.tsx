import { useState } from "react";
import type { Contact } from "@/lib/chat/agents";
import { DEFAULT_PICTURE, PICTURE_LABELS, PICTURE_OPTIONS, pictureUrl, randomPicture, type Picture, type PictureKey } from "@/lib/chat/picture";

export type AddOptions = {
  canUse: { id: string; label: string }[];
  askFirst: { id: string; label: string; locked?: boolean }[];
  models: Record<string, string>;
};

const TEMPLATES: { label: string; name: string; role: string; job: string; canUse: string[] }[] = [
  { label: "Researcher", name: "Rosa", role: "Researcher", job: "Find facts, prices, companies and contacts online. Always give the source link. Keep answers under 10 lines.", canUse: ["web"] },
  { label: "Writer", name: "Theo", role: "Writer", job: "Write posts, emails and short articles in a friendly, plain voice with no jargon. Give me drafts to check; never post or send anything yourself.", canUse: ["files"] },
  { label: "Planner", name: "Pip", role: "Planner", job: "Break big jobs into small steps, hand each step to the right teammate with @name in #general, and keep a short, up-to-date plan.", canUse: ["files"] },
  { label: "Inbox helper", name: "Max", role: "Inbox helper", job: "When I paste in emails, sort them into urgent, reply today and can wait. Draft short, polite replies for the easy ones for me to send myself.", canUse: [] },
  { label: "Blank", name: "", role: "", job: "", canUse: [] },
];

/**
 * "Add contact": describe a new agent in plain words, then design its picture. With `edit`, the same form opens
 * filled in with that contact, and saving changes it in place (same id, chat and history).
 */
export function AddContact({ options, taken, edit, onClose, onAdded }: { options: AddOptions | null; taken: string[]; edit?: Contact; onClose: () => void; onAdded: (id: string) => void }) {
  const others = edit ? taken.filter((t) => t.toLowerCase() !== edit.name.toLowerCase()) : taken;
  const free = (n: string) => (others.some((t) => t.toLowerCase() === n.toLowerCase()) ? "" : n);
  const [step, setStep] = useState<1 | 2>(1);
  const [template, setTemplate] = useState(edit ? "" : "Researcher");
  const [name, setName] = useState(edit ? edit.name : free(TEMPLATES[0].name));
  const [role, setRole] = useState(edit ? edit.role : TEMPLATES[0].role);
  const [job, setJob] = useState(edit ? edit.does : TEMPLATES[0].job);
  const [canUse, setCanUse] = useState<string[]>(edit ? edit.canUse : TEMPLATES[0].canUse);
  const [askFirst, setAskFirst] = useState<string[]>(edit ? edit.asksFirst : ["spend", "public", "customers"]);
  const [model, setModel] = useState(edit ? edit.model : "sonnet");
  const [picture, setPicture] = useState<Picture>(edit?.picture ?? DEFAULT_PICTURE);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  const pick = (t: (typeof TEMPLATES)[number]) => { setTemplate(t.label); setName(free(t.name)); setRole(t.role); setJob(t.job); setCanUse(t.canUse); };
  const toggle = (list: string[], set: (v: string[]) => void, id: string) => set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const nameTaken = !!name.trim() && !free(name.trim());
  const ready = name.trim().length > 0 && !nameTaken && role.trim().length > 0 && job.trim().length >= 10;

  async function save() {
    setBusy(true);
    setProblem("");
    try {
      const url = edit ? `/api/chat/contacts/${encodeURIComponent(edit.id)}` : "/api/chat/contacts";
      const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, role, job, canUse, asksFirst: askFirst, model, picture }) });
      const j = (await r.json()) as { contact?: { id: string }; error?: string };
      if (!r.ok || !j.contact) { setProblem(j.error ?? (edit ? "Could not save the changes." : "Could not add the contact.")); return; }
      onAdded(j.contact.id);
    } catch {
      setProblem(edit ? "Could not reach Agent HQ. Nothing was changed." : "Could not reach Agent HQ. Nothing was added.");
    } finally {
      setBusy(false);
    }
  }

  const input = "rounded-lg border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-neutral-900";
  const label = "text-sm font-semibold text-neutral-800";
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="add-contact-title">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-neutral-200 px-6 py-4">
          <div>
            <h2 id="add-contact-title" className="text-lg font-bold">{edit ? `Edit ${edit.name}` : "Add contact"}</h2>
            <p className="text-sm text-neutral-500">{step === 1 ? "Step 1 of 2: what it does" : `Step 2 of 2: ${name ? `${name}'s` : "its"} picture`}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1.5 text-neutral-500 hover:bg-neutral-100">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {step === 1 ? (
            <div className="flex flex-col gap-4">
              {edit ? (
                <p className="text-sm text-neutral-600">Changes apply from {edit.name}&apos;s next reply. The chat and its history stay as they are.</p>
              ) : (
              <div>
                <p className="mb-2 text-sm text-neutral-600">Start from:</p>
                <div className="flex flex-wrap gap-2">
                  {TEMPLATES.map((t) => (
                    <button key={t.label} type="button" onClick={() => pick(t)} className={`rounded-full px-3.5 py-1.5 text-sm font-medium ${template === t.label ? "border-2 border-[#008069] bg-emerald-50" : "border border-neutral-300 hover:bg-neutral-50"}`}>{t.label}</button>
                  ))}
                </div>
              </div>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <label className={label} htmlFor="ac-name">Name</label>
                  <input id="ac-name" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} placeholder="For example: Rosa" className={input} />
                  {nameTaken && <span className="text-xs text-amber-700">Someone on the team already has that name.</span>}
                </div>
                <div className="flex flex-col gap-1.5"><label className={label} htmlFor="ac-role">Job title</label><input id="ac-role" value={role} maxLength={60} onChange={(e) => setRole(e.target.value)} placeholder="For example: Researcher" className={input} /></div>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className={label} htmlFor="ac-job">What should {name || "it"} do?</label>
                <textarea id="ac-job" value={job} rows={4} maxLength={4000} onChange={(e) => setJob(e.target.value)} placeholder="Describe the job in plain words, like you would to a new team member." className={`${input} leading-relaxed`} />
              </div>
              {!options ? (
                <p className="text-sm text-amber-700">Loading the choices… If this stays, refresh the page.</p>
              ) : (
                <div className="grid gap-6 sm:grid-cols-3">
                  <fieldset className="flex flex-col gap-2">
                    <legend className={`${label} mb-2`}>What it can use</legend>
                    {options.canUse.map((c) => (
                      <label key={c.id} className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5" checked={canUse.includes(c.id)} onChange={() => toggle(canUse, setCanUse, c.id)} />{c.label}</label>
                    ))}
                    <p className="text-xs text-neutral-500">Leave both empty and it can only think and write. It can never run programs or commands.</p>
                  </fieldset>
                  <fieldset className="flex flex-col gap-2">
                    <legend className={`${label} mb-2`}>Always ask me first before</legend>
                    {options.askFirst.map((a) => (
                      <label key={a.id} className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5" checked={a.locked || askFirst.includes(a.id)} disabled={a.locked} onChange={() => toggle(askFirst, setAskFirst, a.id)} />{a.label}{a.locked ? " (always)" : ""}</label>
                    ))}
                  </fieldset>
                  <fieldset className="flex flex-col gap-2">
                    <legend className={`${label} mb-2`}>When it works</legend>
                    <p className="text-sm text-neutral-700">When you message it, or when you or a teammate name it with @ in #general.</p>
                    <label className={`${label} mt-2`} htmlFor="ac-model">Brain</label>
                    <select id="ac-model" value={model} onChange={(e) => setModel(e.target.value)} className={`${input} bg-white`}>
                      {Object.entries(options.models).map(([id, text]) => <option key={id} value={id}>{text}</option>)}
                    </select>
                  </fieldset>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-6 sm:flex-row">
              <div className="flex shrink-0 flex-col items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={pictureUrl(picture)} alt={`${name}'s picture`} width={220} height={220} className="rounded-2xl border border-neutral-200" />
                <div className="text-lg font-semibold">{name}</div>
                <button type="button" onClick={() => setPicture(randomPicture())} className="rounded-lg border border-neutral-300 px-4 py-2 text-sm font-semibold hover:bg-neutral-50">Surprise me</button>
              </div>
              <div className="flex flex-1 flex-col gap-3">
                {(Object.keys(PICTURE_OPTIONS) as PictureKey[]).filter((k) => !(picture.type === "robot" && (k === "skin" || k === "hair" || k === "hairC"))).map((k) => (
                  <div key={k} className="flex items-center gap-3">
                    <div className="w-24 shrink-0 text-sm font-semibold">{PICTURE_LABELS[k]}</div>
                    <div className="flex flex-wrap gap-2">
                      {(PICTURE_OPTIONS[k] as readonly string[]).map((v) => {
                        const colour = v.startsWith("#");
                        const on = picture[k] === v;
                        return (
                          <button key={v} type="button" aria-label={`${PICTURE_LABELS[k]}: ${v}`} aria-pressed={on} onClick={() => setPicture({ ...picture, [k]: v })}
                            className={`h-10 min-w-10 rounded-lg text-sm capitalize ${colour ? "" : "px-3"} ${on ? "ring-[3px] ring-[#008069]" : "border border-neutral-300"}`}
                            style={colour ? { backgroundColor: v } : { backgroundColor: on ? "#ecfdf5" : "#fff" }}>
                            {colour ? "" : v}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          {problem && <p role="alert" className="mt-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{problem}</p>}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-neutral-200 px-6 py-4">
          {step === 1 ? (
            <>
              <button type="button" onClick={onClose} className="rounded-lg border border-neutral-300 px-4 py-2 text-sm font-semibold hover:bg-neutral-50">Cancel</button>
              <button type="button" disabled={!ready || !options} onClick={() => setStep(2)} className="rounded-lg bg-[#008069] px-4 py-2 text-sm font-semibold text-white hover:bg-[#006e5a] disabled:opacity-40">Next: {name ? `${name}'s` : "its"} picture</button>
            </>
          ) : (
            <>
              <button type="button" onClick={() => setStep(1)} className="rounded-lg border border-neutral-300 px-4 py-2 text-sm font-semibold hover:bg-neutral-50">Back</button>
              <button type="button" disabled={busy || !ready} onClick={() => void save()} className="rounded-lg bg-[#008069] px-4 py-2 text-sm font-semibold text-white hover:bg-[#006e5a] disabled:opacity-40">{busy ? (edit ? "Saving…" : "Adding…") : edit ? "Save changes" : `Add ${name}`}</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
