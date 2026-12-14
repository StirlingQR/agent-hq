import { ASK_FIRST, CAN_USE, MODELS, type Contact } from "@/lib/chat/agents";
import { Avatar } from "./Avatar";

/** An agent's contact card, on the right of its private chat. */
export function ContactPanel({ contact, src, onClose, onEdit }: { contact: Contact; src?: string; onClose: () => void; onEdit: () => void }) {
  const heading = "text-[11px] font-semibold uppercase tracking-wider text-neutral-500";
  const uses = CAN_USE.filter((c) => contact.canUse.includes(c.id));
  const asks = ASK_FIRST.filter((a) => a.locked || contact.asksFirst.includes(a.id));
  return (
    <aside className="flex w-80 shrink-0 flex-col overflow-y-auto border-l border-neutral-200 bg-white" aria-label={`${contact.name}'s contact info`}>
      <div className="flex items-center justify-between border-b border-neutral-200 px-4 py-3">
        <h2 className="text-sm font-semibold">Contact info</h2>
        <div className="flex items-center gap-1">
        <button type="button" onClick={onEdit} className="rounded-md border border-neutral-300 px-2.5 py-1 text-xs font-semibold text-neutral-700 hover:bg-neutral-100">
          Edit
        </button>
        <button type="button" onClick={onClose} aria-label="Close contact info" className="rounded-md p-1.5 text-neutral-500 hover:bg-neutral-100">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
        </div>
      </div>
      <div className="flex flex-col items-center gap-2 px-5 pb-4 pt-6 text-center">
        <Avatar member={contact} src={src} size={104} />
        <div className="text-lg font-semibold">{contact.name}</div>
        <div className="text-sm text-neutral-500">{contact.role}</div>
        {contact.addedAt && (
          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
            On the team since {new Date(contact.addedAt).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" })}
          </span>
        )}
      </div>
      <div className="flex flex-col gap-5 px-5 pb-6">
        <section className="flex flex-col gap-1.5">
          <h3 className={heading}>{contact.name}&apos;s job</h3>
          <p className="whitespace-pre-wrap rounded-lg bg-neutral-50 px-3 py-2 text-sm italic leading-relaxed text-neutral-800">&ldquo;{contact.does}&rdquo;</p>
        </section>
        <section className="flex flex-col gap-1.5">
          <h3 className={heading}>Can use</h3>
          {uses.length ? (
            <div className="flex flex-wrap gap-1.5">
              {uses.map((t) => <span key={t.id} title={t.label} className="rounded-full bg-neutral-100 px-2.5 py-1 text-xs text-neutral-700">{t.hint}</span>)}
            </div>
          ) : (
            <p className="text-sm text-neutral-600">Nothing: it can only think and write.</p>
          )}
          <p className="text-xs text-neutral-500">It can never run programs or commands.</p>
        </section>
        <section className="flex flex-col gap-1.5">
          <h3 className={heading}>Asks you first before</h3>
          <ul className="list-disc pl-5 text-sm text-neutral-800">
            {asks.map((a) => <li key={a.id}>{a.label}</li>)}
          </ul>
        </section>
        <section className="flex flex-col gap-1.5">
          <h3 className={heading}>Brain</h3>
          <p className="text-sm text-neutral-800">{MODELS[contact.model] ?? contact.model}</p>
        </section>
      </div>
    </aside>
  );
}
