"use client";

import type { ChatAsk } from "@/lib/chat/agents";

/** An agent's question with one button per answer. A tap hides it at once; the answer is sent in the background. */
export function AskBox({ ask, from, problem, onAnswer, onDismiss }: { ask: ChatAsk; from?: string; problem?: string; onAnswer: (answer: string) => void; onDismiss: () => void }) {
  return (
    <div className="mx-auto mt-3 max-w-xl rounded-xl border border-amber-200 bg-white p-4 shadow-sm">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-orange-700">Question for you{from ? ` from ${from}` : ""}</span>
        <button type="button" onClick={onDismiss} title="Close without answering" aria-label="Close without answering" className="rounded p-0.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
      <div className="text-[15px] font-semibold leading-snug text-neutral-900">{ask.question}</div>
      {problem && <div className="mt-2 text-sm text-amber-700">{problem}</div>}
      <div className="mt-3 flex flex-wrap gap-2">
        {ask.options.map((o, i) => (
          <button
            key={o}
            type="button"
            onClick={() => onAnswer(o)}
            className={i === 0
              ? "rounded-full bg-green-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-green-700"
              : "rounded-full border border-neutral-300 px-4 py-1.5 text-sm font-semibold text-neutral-700 hover:bg-neutral-50"}
          >
            {o}
          </button>
        ))}
      </div>
    </div>
  );
}
