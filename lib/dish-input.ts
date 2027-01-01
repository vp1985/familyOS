import { z } from "zod";
import { parseCategories } from "@/lib/dish-categories";

/** Rezepte sind Vorlagen: Ein Essensplan-Eintrag übernimmt die Werte und bleibt danach unabhängig. */
export const QUICK_MINUTES = 30;
export const DEFAULT_SERVINGS = 4;
export const MAX_SERVINGS = 50;

export const recipeDevices = [
  { key: "standard", label: "Normal", field: "steps" },
  { key: "thermomix", label: "Thermomix", field: "thermomixSteps" },
  { key: "airfryer", label: "Airfryer", field: "airfryerSteps" },
] as const;

export type RecipeDevice = (typeof recipeDevices)[number]["key"];

/** Geräte, die sich ausschalten lassen. Normal kochen geht immer. */
export const kitchenDevices = recipeDevices.filter(({ key }) => key !== "standard");

type DeviceSteps = { steps?: string | null; thermomixSteps?: string | null; airfryerSteps?: string | null };

/** Zubereitungen, die gerade gehen, und die Geräte, ohne die das Rezept nicht geht. */
export function recipeOptions(dish: DeviceSteps, disabled: readonly string[]) {
  const written = recipeDevices.filter(({ field }) => dish[field]);
  const usable = written.filter(({ key }) => !disabled.includes(key));
  return { usable, missing: usable.length === 0 ? written : [] };
}

/** Browser schicken jeden Zeilenumbruch als zwei Zeichen, im Formular zählt er als eins. */
const optionalText = (max: number) => z.string().transform((value) => value.replace(/\r\n?/g, "\n").trim()).pipe(z.string().max(max)).optional().transform((value) => value || null);

const dishSchema = z.object({
  name: z.string().trim().min(2).max(120),
  ingredients: optionalText(2000),
  note: optionalText(2000),
  servings: z.coerce.number().int().min(1).max(MAX_SERVINGS),
  minutes: z.union([z.literal("").transform(() => null), z.coerce.number().int().min(1).max(1440)]).optional().transform((value) => value ?? null),
  // Nur Webadressen, sonst ließe sich über den Link Skript-Code ausführen.
  link: z.union([z.literal("").transform(() => null), z.string().trim().max(500).regex(/^https?:\/\/\S+$/i)]).optional().transform((value) => value ?? null),
  categories: z.array(z.unknown()).optional().transform((values) => parseCategories(values ?? [])),
  steps: optionalText(6000),
  thermomixSteps: optionalText(6000),
  airfryerSteps: optionalText(6000),
});

/** „Nudeln“ und „ nudeln “ sind dasselbe Gericht. */
export const dishKey = (name: string) => name.trim().replace(/\s+/g, " ").toLocaleLowerCase("de-DE");

export function parseDish(input: Partial<Record<keyof z.input<typeof dishSchema>, unknown>>) {
  const parsed = dishSchema.safeParse(input);
  return parsed.success ? { ...parsed.data, nameKey: dishKey(parsed.data.name) } : null;
}

export function parseServings(value: unknown): number | null {
  const servings = typeof value === "string" && /^\d{1,2}$/.test(value.trim()) ? Number(value) : 0;
  return servings >= 1 && servings <= MAX_SERVINGS ? servings : null;
}

export const isQuick = (dish: { minutes: number | null }) => dish.minutes !== null && dish.minutes <= QUICK_MINUTES;

export const textLines = (text: string | null) => (text ?? "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);

const fractions: Record<string, number> = { "¼": 0.25, "½": 0.5, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3 };
const number = "(?:\\d+\\s+\\d/\\d|\\d/\\d|\\d*[¼½¾⅓⅔]|\\d{1,3}(?:\\.\\d{3})+|\\d+(?:[.,]\\d+)?)";
const amountPattern = new RegExp(`^((?:[-*•]\\s*)?(?:ca\\.\\s*)?)(${number})(?:(\\s*[-–]\\s*)(${number}))?(?![\\d.,/]|\\s*%)(.*)$`, "i");

function readAmount(text: string): number {
  if (/^\d{1,3}(?:\.\d{3})+$/.test(text)) return Number(text.replaceAll(".", ""));
  const unicode = /^(\d*)([¼½¾⅓⅔])$/.exec(text);
  if (unicode) return Number(unicode[1] || 0) + fractions[unicode[2]];
  return text.split(/\s+/).reduce((sum, part) => {
    const [top, bottom] = part.replace(",", ".").split("/").map(Number);
    return sum + (bottom ? top / bottom : top);
  }, 0);
}

function writeAmount(value: number, rest: string): string {
  const large = /^\s*(?:kg|l|liter|kilo)\b/i.test(rest);
  const step = large ? 0.05 : value >= 50 ? 5 : value >= 10 ? 1 : value >= 3 ? 0.5 : 0.25;
  const rounded = Math.max(step, Math.round(value / step) * step);
  return String(Math.round(rounded * 100) / 100).replace(".", ",");
}

/** Rechnet die Menge am Zeilenanfang um. Zeilen ohne Menge („Salz“) bleiben, wie sie sind. */
export function scaleIngredients(text: string, from: number, to: number): string {
  if (from === to || from <= 0 || to <= 0) return text;
  return text.split(/\r?\n/).map((line) => {
    const match = amountPattern.exec(line.trim());
    if (!match) return line;
    const [, prefix, first, dash, second, rest] = match;
    const scaled = (amount: string) => writeAmount((readAmount(amount) * to) / from, rest);
    return `${prefix}${scaled(first)}${dash ? `-${scaled(second)}` : ""}${rest}`;
  }).join("\n");
}
