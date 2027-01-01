/** Farben für Personen. Das mittlere Grün gehört der ganzen Familie. Neue Farben hinten anhängen: In dieser Reihenfolge werden sie vergeben. Klassen ausgeschrieben, damit Tailwind sie findet. */
export const memberColors = {
  blue: { label: "Blau", dot: "bg-blue-600", chip: "bg-blue-200 text-blue-950 hover:bg-blue-300", card: "border-blue-500 bg-blue-100" },
  orange: { label: "Orange", dot: "bg-orange-500", chip: "bg-orange-200 text-orange-950 hover:bg-orange-300", card: "border-orange-500 bg-orange-100" },
  violet: { label: "Lila", dot: "bg-violet-600", chip: "bg-violet-200 text-violet-950 hover:bg-violet-300", card: "border-violet-500 bg-violet-100" },
  rose: { label: "Rot", dot: "bg-rose-600", chip: "bg-rose-200 text-rose-950 hover:bg-rose-300", card: "border-rose-500 bg-rose-100" },
  cyan: { label: "Türkis", dot: "bg-cyan-500", chip: "bg-cyan-200 text-cyan-950 hover:bg-cyan-300", card: "border-cyan-500 bg-cyan-100" },
  fuchsia: { label: "Pink", dot: "bg-fuchsia-500", chip: "bg-fuchsia-200 text-fuchsia-950 hover:bg-fuchsia-300", card: "border-fuchsia-500 bg-fuchsia-100" },
  lime: { label: "Hellgrün", dot: "bg-lime-500", chip: "bg-lime-200 text-lime-950 hover:bg-lime-300", card: "border-lime-500 bg-lime-100" },
  slate: { label: "Grau", dot: "bg-slate-500", chip: "bg-slate-300 text-slate-950 hover:bg-slate-400", card: "border-slate-500 bg-slate-200" },
  yellow: { label: "Gelb", dot: "bg-yellow-400", chip: "bg-yellow-300 text-yellow-950 hover:bg-yellow-400", card: "border-yellow-400 bg-yellow-200" },
  sky: { label: "Hellblau", dot: "bg-sky-300", chip: "bg-sky-300 text-sky-950 hover:bg-sky-400", card: "border-sky-300 bg-sky-200" },
  navy: { label: "Dunkelblau", dot: "bg-blue-950", chip: "bg-blue-950 text-white hover:bg-blue-900", card: "border-blue-950 bg-blue-300" },
  forest: { label: "Dunkelgrün", dot: "bg-green-900", chip: "bg-green-900 text-white hover:bg-green-800", card: "border-green-900 bg-green-300" },
  brown: { label: "Braun", dot: "bg-amber-800", chip: "bg-amber-800 text-white hover:bg-amber-900", card: "border-amber-800 bg-amber-800/30" },
  wine: { label: "Weinrot", dot: "bg-red-900", chip: "bg-red-900 text-white hover:bg-red-800", card: "border-red-900 bg-red-300" },
  pink: { label: "Rosa", dot: "bg-pink-300", chip: "bg-pink-300 text-pink-950 hover:bg-pink-400", card: "border-pink-300 bg-pink-200" },
  black: { label: "Schwarz", dot: "bg-slate-950", chip: "bg-slate-950 text-white hover:bg-slate-800", card: "border-slate-950 bg-slate-300" },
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
