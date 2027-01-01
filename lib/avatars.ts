/**
 * Gezeichnete Personen: Frisur, Haar- und Hautfarbe sind frei kombinierbar, was Emojis nicht können.
 * Gespeichert wird ein Kürzel wie „avatar:f-braid:blond:light“ im selben Feld wie ein Emoji.
 */
export const hairStyles = [
  { key: "f-open", group: "f", label: "Offene Haare" },
  { key: "f-braid", group: "f", label: "Zopf" },
  { key: "f-pigtails", group: "f", label: "Doppelzopf" },
  { key: "f-ponytail", group: "f", label: "Pferdeschwanz" },
  { key: "f-curls", group: "f", label: "Locken" },
  { key: "f-bob", group: "f", label: "Bob" },
  { key: "f-bun", group: "f", label: "Dutt" },
  { key: "m-short", group: "m", label: "Kurze Haare" },
  { key: "m-part", group: "m", label: "Seitenscheitel" },
  { key: "m-undercut", group: "m", label: "Undercut" },
  { key: "m-curls", group: "m", label: "Kurze Locken" },
  { key: "m-long", group: "m", label: "Mittellange Haare" },
  { key: "m-buzz", group: "m", label: "Rasiert" },
  { key: "m-bald", group: "m", label: "Glatze" },
] as const;
export const hairColors = [
  { key: "blond", label: "Blond", hex: "#ecc45c" },
  { key: "brown", label: "Braun", hex: "#7d4a27" },
  { key: "black", label: "Schwarz", hex: "#25201f" },
  { key: "gray", label: "Grau", hex: "#a9afb8" },
  { key: "red", label: "Rot", hex: "#c8562a" },
] as const;
/** `tone` ist die passende Emoji-Hautfarbe für Stellen, an denen nur Text geht. */
export const skinColors = [
  { key: "light", label: "Hell", hex: "#f8d6b8", tone: "🏻" },
  { key: "medium", label: "Mittel", hex: "#e0ac7e", tone: "🏽" },
  { key: "brown", label: "Braun", hex: "#b0703f", tone: "🏾" },
  { key: "dark", label: "Dunkel", hex: "#5c3a28", tone: "🏿" },
] as const;

export type HairStyle = (typeof hairStyles)[number]["key"];
export type HairColor = (typeof hairColors)[number]["key"];
export type SkinColor = (typeof skinColors)[number]["key"];
export type Avatar = { style: HairStyle; hair: HairColor; skin: SkinColor; beard: boolean };

const PREFIX = "avatar:";
const keyIn = <T extends string>(options: ReadonlyArray<{ key: T }>, value: string | undefined) => options.find(({ key }) => key === value)?.key;
const isMale = (style: HairStyle) => style.startsWith("m-");

export function formatAvatar({ style, hair, skin, beard }: Avatar) {
  return `${PREFIX}${style}:${hair}:${skin}${beard && isMale(style) ? ":beard" : ""}`;
}

export function parseAvatar(icon?: string | null): Avatar | null {
  if (!icon?.startsWith(PREFIX)) return null;
  const [styleKey, hairKey, skinKey, extra, ...rest] = icon.slice(PREFIX.length).split(":");
  const style = keyIn(hairStyles, styleKey);
  const hair = keyIn(hairColors, hairKey);
  const skin = keyIn(skinColors, skinKey);
  if (!style || !hair || !skin || rest.length > 0 || (extra !== undefined && (extra !== "beard" || !isMale(style)))) return null;
  return { style, hair, skin, beard: extra === "beard" };
}

/** Symbol für Auswahllisten und andere Stellen, die nur Text zeigen: das ähnlichste Emoji. */
export function iconText(icon?: string | null): string | null {
  if (!icon) return null;
  if (!icon.startsWith(PREFIX)) return icon;
  const avatar = parseAvatar(icon);
  if (!avatar) return null;
  const { style, hair, skin, beard } = avatar;
  const tone = skinColors.find(({ key }) => key === skin)!.tone;
  if (beard) return `🧔${tone}`;
  const person = `${isMale(style) ? "👨" : "👩"}${tone}`;
  if (style === "m-bald") return `${person}\u200d🦲`;
  if (hair === "gray") return `${person}\u200d🦳`;
  if (hair === "red") return `${person}\u200d🦰`;
  if (style.endsWith("curls")) return `${person}\u200d🦱`;
  if (hair === "blond") return `👱${tone}\u200d${isMale(style) ? "♂️" : "♀️"}`;
  return person;
}
