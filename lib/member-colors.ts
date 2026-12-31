/** Farben für Personen. Grün gehört der ganzen Familie, Gelb dem Wochenende. Klassen ausgeschrieben, damit Tailwind sie findet. */
export const memberColors = {
  blue: { label: "Blau", dot: "bg-blue-600", chip: "bg-blue-200 text-blue-950 hover:bg-blue-300", card: "border-blue-500 bg-blue-100" },
  orange: { label: "Orange", dot: "bg-orange-500", chip: "bg-orange-200 text-orange-950 hover:bg-orange-300", card: "border-orange-500 bg-orange-100" },
  violet: { label: "Lila", dot: "bg-violet-600", chip: "bg-violet-200 text-violet-950 hover:bg-violet-300", card: "border-violet-500 bg-violet-100" },
  rose: { label: "Rot", dot: "bg-rose-600", chip: "bg-rose-200 text-rose-950 hover:bg-rose-300", card: "border-rose-500 bg-rose-100" },
  cyan: { label: "Türkis", dot: "bg-cyan-500", chip: "bg-cyan-200 text-cyan-950 hover:bg-cyan-300", card: "border-cyan-500 bg-cyan-100" },
  fuchsia: { label: "Pink", dot: "bg-fuchsia-500", chip: "bg-fuchsia-200 text-fuchsia-950 hover:bg-fuchsia-300", card: "border-fuchsia-500 bg-fuchsia-100" },
  lime: { label: "Hellgrün", dot: "bg-lime-500", chip: "bg-lime-200 text-lime-950 hover:bg-lime-300", card: "border-lime-500 bg-lime-100" },
  slate: { label: "Grau", dot: "bg-slate-500", chip: "bg-slate-300 text-slate-950 hover:bg-slate-400", card: "border-slate-500 bg-slate-200" },
} as const;

export const familyColor = { label: "Ganze Familie", dot: "bg-emerald-600", chip: "bg-emerald-200 text-emerald-950 hover:bg-emerald-300", card: "border-emerald-500 bg-emerald-100" };

export type MemberColor = keyof typeof memberColors;

export const memberColorKeys = Object.keys(memberColors) as MemberColor[];

export function parseMemberColor(value?: string | null): MemberColor | null {
  return memberColorKeys.find((key) => key === value) ?? null;
}

/** Ohne Person oder mit unbekannter Farbe gilt die Familienfarbe. */
export function colorOf(member?: { color: string | null } | null) {
  const key = parseMemberColor(member?.color);
  return key ? memberColors[key] : familyColor;
}

/** Die am seltensten vergebene Farbe, bei Gleichstand die erste. */
export function nextMemberColor(used: Array<string | null>): MemberColor {
  const count = (key: MemberColor) => used.filter((color) => color === key).length;
  return memberColorKeys.reduce((best, key) => count(key) < count(best) ? key : best);
}
