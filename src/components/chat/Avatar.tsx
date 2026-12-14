import type { Member } from "@/lib/chat/agents";

type Props = {
  member: Member;
  /** Picture URL (a file in public/agents or a picture-maker picture), if this member has one. */
  src?: string;
  size?: number;
};

/** A picture when one exists, otherwise a coloured square with initials. */
export function Avatar({ member, src, size = 36 }: Props) {
  const style = { width: size, height: size };
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={member.name} style={style} className="shrink-0 rounded-full object-contain" />;
  }
  return (
    <div
      style={{ ...style, backgroundColor: member.color, fontSize: Math.round(size * 0.38) }}
      className="flex shrink-0 select-none items-center justify-center rounded-lg font-semibold text-white"
      aria-label={member.name}
    >
      {member.initials}
    </div>
  );
}
