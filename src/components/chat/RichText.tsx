// Agents write Markdown. This turns it into real bold, lists, headings and tables, without ever putting their text
// into the page as HTML (every piece is a React text node, so nothing in a message can run as code).
import { Fragment, type ReactNode } from "react";

export type Block =
  | { kind: "p"; lines: string[] }
  | { kind: "h"; text: string }
  | { kind: "ul"; items: string[] }
  | { kind: "ol"; items: string[]; start: number }
  | { kind: "quote"; lines: string[] }
  | { kind: "table"; head: string[]; rows: string[][] }
  | { kind: "hr" };

const BULLET = /^\s*[-*•]\s+(.*)$/;
const NUMBER = /^\s*(\d+)[.)]\s+(.*)$/;
const HEADING = /^\s*#{1,6}\s+(.*?)\s*#*\s*$/;
const RULE = /^\s*([-*_])(\s*\1){2,}\s*$/;
const TABLE_ROW = /^\s*\|.*\|\s*$/;
const TABLE_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

function cells(line: string): string[] {
  return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
}

/** Splits a message into blocks (pure, tested). */
export function parseBlocks(text: string): Block[] {
  const lines = String(text ?? "").replace(/\r\n?/g, "\n").split("\n");
  const out: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    if (TABLE_ROW.test(line) && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1])) {
      const head = cells(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && TABLE_ROW.test(lines[i])) rows.push(cells(lines[i++]));
      out.push({ kind: "table", head, rows });
      continue;
    }
    if (RULE.test(line)) { out.push({ kind: "hr" }); i++; continue; }
    const hm = HEADING.exec(line);
    if (hm) { out.push({ kind: "h", text: hm[1] }); i++; continue; }
    if (BULLET.test(line)) {
      const items: string[] = [];
      while (i < lines.length && BULLET.test(lines[i])) items.push(BULLET.exec(lines[i++])![1]);
      out.push({ kind: "ul", items });
      continue;
    }
    const nm = NUMBER.exec(line);
    if (nm) {
      const items: string[] = [];
      while (i < lines.length && NUMBER.test(lines[i])) items.push(NUMBER.exec(lines[i++])![2]);
      out.push({ kind: "ol", items, start: Number(nm[1]) || 1 });
      continue;
    }
    if (/^\s*>/.test(line)) {
      const q: string[] = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) q.push(lines[i++].replace(/^\s*>\s?/, ""));
      out.push({ kind: "quote", lines: q });
      continue;
    }
    const p: string[] = [];
    while (
      i < lines.length && lines[i].trim() && !BULLET.test(lines[i]) && !NUMBER.test(lines[i]) && !HEADING.test(lines[i]) &&
      !RULE.test(lines[i]) && !/^\s*>/.test(lines[i]) && !(TABLE_ROW.test(lines[i]) && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1]))
    ) p.push(lines[i++]);
    out.push({ kind: "p", lines: p });
  }
  return out;
}

/** The message as plain words, for one-line previews in the sidebar (pure, tested). */
export function plainText(text: string): string {
  return String(text ?? "")
    .replace(/^\s*\|?\s*:?-{2,}.*$/gm, "")
    .replace(/^\s*#{1,6}\s+/gm, "")
    .replace(/^\s*[-*•]\s+/gm, "• ")
    .replace(/\*\*(.+?)\*\*|__(.+?)__/g, "$1$2")
    .replace(/(^|[^*\w])\*(?!\s)([^*\n]+?)\*(?!\w)/g, "$1$2")
    .replace(/`([^`\n]+)`/g, "$1")
    .replace(/\[([^\]\n]+)\]\((https?:\/\/[^)\s]+)\)/g, "$1")
    .replace(/\|/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, " ")
    .trim();
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function inline(text: string, mentionIds: string[], key: string): ReactNode[] {
  const ids = mentionIds.map(escapeRe).join("|");
  const parts = [
    "\\*\\*(?!\\s)[^\\n]+?\\*\\*",
    "__(?!\\s)[^\\n]+?__",
    "`[^`\\n]+`",
    "\\[[^\\]\\n]+\\]\\(https?:\\/\\/[^)\\s]+\\)",
    "https?:\\/\\/[^\\s)<>\\]]+",
    "(?<![\\w*])\\*(?![\\s*])[^*\\n]+?\\*(?![\\w*])",
  ];
  if (ids) parts.push(`@(?:${ids})(?![\\w-])`);
  const re = new RegExp(parts.join("|"), "gi");
  const out: ReactNode[] = [];
  let at = 0;
  let n = 0;
  for (const m of text.matchAll(re)) {
    const t = m[0];
    const idx = m.index ?? 0;
    if (idx > at) out.push(text.slice(at, idx));
    const k = `${key}-${n++}`;
    if (t.startsWith("**") || t.startsWith("__")) out.push(<strong key={k} className="font-semibold">{inline(t.slice(2, -2), mentionIds, k)}</strong>);
    else if (t.startsWith("`")) out.push(<code key={k} className="rounded bg-neutral-100 px-1 font-mono text-[13px]">{t.slice(1, -1)}</code>);
    else if (t.startsWith("[")) {
      const mm = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(t)!;
      out.push(<a key={k} href={mm[2]} target="_blank" rel="noopener noreferrer" className="text-blue-700 underline">{mm[1]}</a>);
    } else if (/^https?:/i.test(t)) {
      const clean = t.replace(/[.,;:!?]+$/, "");
      out.push(<a key={k} href={clean} target="_blank" rel="noopener noreferrer" className="break-all text-blue-700 underline">{clean}</a>);
      if (clean.length < t.length) out.push(t.slice(clean.length));
    } else if (t.startsWith("@")) out.push(<span key={k} className="rounded bg-blue-100 px-1 font-medium text-blue-800">{t}</span>);
    else out.push(<em key={k}>{inline(t.slice(1, -1), mentionIds, k)}</em>);
    at = idx + t.length;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}

export function RichText({ text, mentionIds = [] }: { text: string; mentionIds?: string[] }) {
  const blocks = parseBlocks(text);
  return (
    <div className="space-y-1.5 break-words text-[15px] leading-relaxed text-neutral-800">
      {blocks.map((b, i) => {
        const k = `b${i}`;
        switch (b.kind) {
          case "h":
            return <p key={k} className="pt-1 text-[15px] font-semibold text-neutral-900">{inline(b.text, mentionIds, k)}</p>;
          case "ul":
            return (
              <ul key={k} className="list-disc space-y-0.5 pl-5 marker:text-neutral-400">
                {b.items.map((it, j) => <li key={j}>{inline(it, mentionIds, `${k}-${j}`)}</li>)}
              </ul>
            );
          case "ol":
            return (
              <ol key={k} start={b.start} className="list-decimal space-y-0.5 pl-5 marker:text-neutral-500">
                {b.items.map((it, j) => <li key={j}>{inline(it, mentionIds, `${k}-${j}`)}</li>)}
              </ol>
            );
          case "quote":
            return (
              <blockquote key={k} className="border-l-2 border-neutral-300 pl-3 text-neutral-600">
                {b.lines.map((l, j) => <Fragment key={j}>{j > 0 && <br />}{inline(l, mentionIds, `${k}-${j}`)}</Fragment>)}
              </blockquote>
            );
          case "table":
            return (
              <div key={k} className="overflow-x-auto">
                <table className="my-1 border-collapse text-[14px]">
                  <thead>
                    <tr>{b.head.map((c, j) => <th key={j} className="border border-neutral-200 bg-neutral-50 px-2 py-1 text-left font-semibold">{inline(c, mentionIds, `${k}-h${j}`)}</th>)}</tr>
                  </thead>
                  <tbody>
                    {b.rows.map((r, ri) => (
                      <tr key={ri}>{r.map((c, j) => <td key={j} className="border border-neutral-200 px-2 py-1 align-top">{inline(c, mentionIds, `${k}-${ri}-${j}`)}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case "hr":
            return <hr key={k} className="my-2 border-neutral-200" />;
          default:
            return (
              <p key={k} className="whitespace-pre-wrap">
                {b.lines.map((l, j) => <Fragment key={j}>{j > 0 && "\n"}{inline(l, mentionIds, `${k}-${j}`)}</Fragment>)}
              </p>
            );
        }
      })}
    </div>
  );
}
