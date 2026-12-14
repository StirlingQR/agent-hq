/**
 * The picture maker: a small cartoon face (person or robot) built from fixed shapes, so every picture is a tiny SVG
 * that can be stored inside the contact itself. Safe to use in the browser and on the server.
 */
export const PICTURE_OPTIONS = {
  type: ["person", "robot"],
  bg: ["#CDEBE3", "#FDE2CC", "#DCE3F7", "#EEE1F5", "#FBEFB3", "#E4E4E0"],
  skin: ["#F2C9A8", "#E8B48F", "#C58C68", "#9C6B4E", "#6B4632"],
  hair: ["none", "short", "long", "bun"],
  hairC: ["#16181D", "#3B2A20", "#B5532C", "#D9B26A", "#7A7A7A"],
  face: ["smile", "grin", "calm"],
  extra: ["none", "glasses", "headset", "cap"],
  shirt: ["#0F766E", "#1C7ED6", "#AE3EC9", "#E8590C", "#2F9E44", "#495057"],
} as const;

export type PictureKey = keyof typeof PICTURE_OPTIONS;
export type Picture = Record<PictureKey, string>;
export const DEFAULT_PICTURE: Picture = { type: "person", bg: "#CDEBE3", skin: "#E8B48F", hair: "short", hairC: "#3B2A20", face: "smile", extra: "none", shirt: "#0F766E" };
export const PICTURE_LABELS: Record<PictureKey, string> = { type: "Type", bg: "Background", skin: "Skin", hair: "Hair", hairC: "Hair colour", face: "Face", extra: "Extra", shirt: "Top" };

const HAIR: Record<string, string> = {
  none: "",
  short: "M52 92 C52 48 148 48 148 92 C138 70 62 70 52 92Z",
  long: "M50 96 C44 38 156 38 150 96 L156 156 L136 156 L140 90 C122 70 78 70 60 90 L64 156 L44 156Z",
  bun: "M52 92 C52 48 148 48 148 92 C138 70 62 70 52 92Z M84 46 a16 16 0 1 0 32 0 a16 16 0 1 0 -32 0",
};
const MOUTH: Record<string, [string, string]> = { smile: ["M84 118 Q100 134 116 118", ""], grin: ["", "M82 114 Q100 142 118 114Z"], calm: ["M88 122 L112 122", ""] };
const EXTRA: Record<string, [string, string, string]> = {
  none: ["", "", "#16181D"],
  glasses: ["M68 98 a14 14 0 1 0 28 0 a14 14 0 1 0 -28 0 M104 98 a14 14 0 1 0 28 0 a14 14 0 1 0 -28 0 M96 98 L104 98", "", "#16181D"],
  headset: ["M46 104 C46 36 154 36 154 104 M48 122 Q58 146 84 140", "M38 92 h16 v28 h-16Z M146 92 h16 v28 h-16Z", "#0F766E"],
  cap: ["", "M50 80 C52 38 148 38 150 80Z M140 76 L180 84 L150 90Z", "#C2410C"],
};

export function pictureSvg(p: Picture): string {
  const robot = p.type === "robot";
  const head = robot ? "#B9C2CC" : p.skin;
  const [mLine, mFill] = MOUTH[p.face] ?? MOUTH.smile;
  const [eLine, eFill, eCol] = EXTRA[p.extra] ?? EXTRA.none;
  const path = (d: string, attrs: string) => (d ? `<path d="${d}" ${attrs}/>` : "");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">`
    + `<circle cx="100" cy="100" r="100" fill="${p.bg}"/>`
    + `<path d="M40 200 C40 150 160 150 160 200Z" fill="${p.shirt}"/>`
    + (robot ? `<path d="M100 52 L100 30 M94 26 a6 6 0 1 0 12 0 a6 6 0 1 0 -12 0" fill="${head}" stroke="${head}" stroke-width="6" stroke-linecap="round"/>` : "")
    + (robot ? `<rect x="50" y="52" width="100" height="92" rx="20" fill="${head}"/>` : `<circle cx="100" cy="95" r="48" fill="${head}"/>`)
    + (robot ? "" : path(HAIR[p.hair] ?? "", `fill="${p.hairC}"`))
    + `<path d="M76 98 a6 6 0 1 0 12 0 a6 6 0 1 0 -12 0 M112 98 a6 6 0 1 0 12 0 a6 6 0 1 0 -12 0" fill="#16181D"/>`
    + path(mLine, 'fill="none" stroke="#16181D" stroke-width="5" stroke-linecap="round"')
    + path(mFill, 'fill="#16181D"')
    + path(eLine, 'fill="none" stroke="#16181D" stroke-width="5" stroke-linecap="round"')
    + path(eFill, `fill="${eCol}"`)
    + `</svg>`;
}

export const pictureUrl = (p: Picture) => `data:image/svg+xml;utf8,${encodeURIComponent(pictureSvg(p))}`;

/** A picture from untrusted input, or undefined. Only the fixed choices above are accepted. */
export function cleanPicture(input: unknown): Picture | undefined {
  if (!input || typeof input !== "object") return undefined;
  const raw = input as Record<string, unknown>;
  const out = { ...DEFAULT_PICTURE };
  for (const k of Object.keys(PICTURE_OPTIONS) as PictureKey[]) {
    const v = raw[k];
    if (typeof v === "string" && (PICTURE_OPTIONS[k] as readonly string[]).includes(v)) out[k] = v;
  }
  return out;
}

/** A random picture, for "Surprise me". */
export function randomPicture(): Picture {
  return Object.fromEntries((Object.keys(PICTURE_OPTIONS) as PictureKey[]).map((k) => {
    const list = PICTURE_OPTIONS[k] as readonly string[];
    return [k, list[Math.floor(Math.random() * list.length)]];
  })) as Picture;
}
