import { MAX_SERVINGS } from "@/lib/dish-input";

/**
 * Liest Rezepte aus den Angaben, die Rezeptseiten für Suchmaschinen mitliefern (schema.org/Recipe als JSON-LD).
 * Alles hier ist fremder Inhalt: Es wird nur als reiner Text übernommen und vor dem Speichern geprüft.
 */
export type ImportedRecipe = {
  name: string;
  servings: number | null;
  minutes: number | null;
  ingredients: string | null;
  steps: string | null;
  thermomixSteps: string | null;
  airfryerSteps: string | null;
  /** Etwas war zu lang für das Formular. */
  shortened: boolean;
};

const entities: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " ", auml: "ä", ouml: "ö", uuml: "ü", Auml: "Ä", Ouml: "Ö", Uuml: "Ü", szlig: "ß",
  eacute: "é", egrave: "è", agrave: "à", ccedil: "ç", deg: "°", frac12: "½", frac14: "¼", frac34: "¾", ndash: "–", mdash: "—", hellip: "…",
  bdquo: "„", ldquo: "“", rdquo: "”", lsquo: "‘", rsquo: "’", sbquo: "‚", times: "×", bull: "•", shy: "",
};

function decodeEntities(text: string): string {
  return text.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]+\d*));/gi, (match, decimal, hex, name) => {
    if (name) return entities[name] ?? match;
    const code = decimal ? Number(decimal) : parseInt(hex, 16);
    return code > 31 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : " ";
  });
}

/** Reiner Text, ein Absatz pro Zeile. Manche Seiten verschlüsseln Umlaute doppelt. */
function plainLines(value: unknown): string[] {
  if (typeof value !== "string" && typeof value !== "number") return [];
  return decodeEntities(decodeEntities(String(value)))
    .replace(/<(?:br|\/?p|\/?li|\/?div|\/?ol|\/?ul|\/h\d)\b[^>]{0,500}>/gi, "\n")
    .replace(/<\/?[a-z][^>]{0,500}>/gi, "")
    .split(/[\r\n]+/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

const plain = (value: unknown) => plainLines(value).join(" ");
const list = (value: unknown): unknown[] => Array.isArray(value) ? value : value === undefined || value === null ? [] : [value];
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

function findRecipe(value: unknown, depth = 0): Record<string, unknown> | null {
  if (depth > 8 || typeof value !== "object" || value === null) return null;
  if (isObject(value) && list(value["@type"]).some((type) => typeof type === "string" && /(?:^|[/:])Recipe$/.test(type)) && plain(value.name) && (value.recipeIngredient || value.ingredients || value.recipeInstructions)) return value;
  for (const child of Object.values(value)) {
    const found = findRecipe(child, depth + 1);
    if (found) return found;
  }
  return null;
}

function readJson(text: string): unknown {
  const cleaned = text.replace(/^\s*(?:<!--|\/\*<!\[CDATA\[\*\/|<!\[CDATA\[)|(?:-->|\/\*\]\]>\*\/|\]\]>)\s*$/g, "");
  // Echte Zeilenumbrüche mitten im Text sind in JSON verboten, kommen aber vor.
  for (const candidate of [cleaned, cleaned.replace(/[\u0000-\u001f]+/g, " ")]) {
    try {
      return JSON.parse(candidate);
    } catch { /* nächster Versuch */ }
  }
  return null;
}

/** „PT1H30M“ sind 90 Minuten. */
export function parseDuration(value: unknown): number | null {
  const match = typeof value === "string" ? /^P(?:(\d{1,3})D)?(?:T(?:(\d{1,4})H)?(?:(\d{1,5})M)?(?:\d+(?:\.\d+)?S)?)?$/i.exec(value.trim()) : null;
  const minutes = match ? Number(match[1] ?? 0) * 1440 + Number(match[2] ?? 0) * 60 + Number(match[3] ?? 0) : 0;
  return minutes > 0 && minutes <= 1440 ? minutes : null;
}

function readServings(value: unknown): number | null {
  for (const entry of list(value)) {
    const servings = Number(/\d+/.exec(plain(entry))?.[0] ?? 0);
    if (servings >= 1 && servings <= MAX_SERVINGS) return servings;
  }
  return null;
}

const readIngredients = (recipe: Record<string, unknown>) => list(recipe.recipeIngredient ?? recipe.ingredients)
  .flatMap((entry) => list(recipe.recipeIngredient ?? recipe.ingredients).length === 1 ? plainLines(entry) : [plain(entry)])
  .map((line) => line.replace(/^(\d+)\s+([¼½¾⅓⅔])/, "$1$2"))
  .filter(Boolean);

function readSteps(value: unknown, depth = 0): string[] {
  if (depth > 4) return [];
  return list(value).flatMap((entry) => {
    if (!isObject(entry)) return plainLines(entry);
    if (entry.itemListElement) {
      const title = plain(entry.name);
      return [...(title ? [`${title.replace(/:$/, "")}:`] : []), ...readSteps(entry.itemListElement, depth + 1)];
    }
    if (isObject(entry.item)) return readSteps(entry.item, depth + 1);
    const text = plainLines(entry.text);
    return text.length > 0 ? text : plainLines(entry.name);
  });
}

function tidySteps(lines: string[]): string[] {
  const steps = lines.map((line) => line.replace(/^(?:Schritt\s*)?\d{1,2}[.):]\s+/i, "").trim()).filter((line) => line && !/^Schritt\s*\d+:?$/i.test(line));
  // Ein einziger langer Absatz lässt sich beim Kochen nicht abhaken. Abkürzungen wie „z. B.“ trennen nicht.
  return steps.length === 1 && steps[0].length > 200 ? steps[0].split(/(?<=\p{L}{3}[.!?])\s+(?=\p{Lu})/u) : steps;
}

/** Ganze Zeilen behalten, bis das Feld voll ist. */
function fit(lines: string[], max: number): { text: string | null; cut: boolean } {
  const kept: string[] = [];
  let length = 0;
  for (const line of lines) {
    length += line.length + 1;
    if (length > max) return { text: kept.join("\n") || line.slice(0, max), cut: true };
    kept.push(line);
  }
  return { text: kept.join("\n") || null, cut: false };
}

export function readRecipeFromHtml(html: string): ImportedRecipe | null {
  for (const [, script] of html.matchAll(/<script\b[^>]{0,500}?application\/ld\+json[^>]{0,500}>([\s\S]*?)<\/script/gi)) {
    const recipe = findRecipe(readJson(script));
    if (!recipe) continue;
    const name = plain(recipe.name).slice(0, 120).trim();
    if (name.length < 2) continue;
    const ingredients = fit(readIngredients(recipe), 2000);
    const steps = fit(tidySteps(readSteps(recipe.recipeInstructions)), 6000);
    const field = /Linkslauf|Varoma|Mixtopf|Stufe\s*\d/i.test(steps.text ?? "") ? "thermomixSteps" : /air\s?-?fryer|hei(?:ß|ss)luftfritteuse/i.test(name) ? "airfryerSteps" : "steps";
    const parts = [recipe.prepTime, recipe.cookTime].map(parseDuration);
    return {
      name,
      servings: readServings(recipe.recipeYield ?? recipe.yield),
      minutes: parseDuration(recipe.totalTime) ?? ((parts[0] ?? 0) + (parts[1] ?? 0) || null),
      ingredients: ingredients.text,
      steps: null,
      thermomixSteps: null,
      airfryerSteps: null,
      [field]: steps.text,
      shortened: ingredients.cut || steps.cut,
    };
  }
  return null;
}

/** Nimmt auch geteilten Text wie „Schau mal: https://…“ und lässt Werbe-Anhängsel weg. */
export function parseRecipeLink(text: string | undefined): string | null {
  const match = /https?:\/\/[^\s<>"]+/i.exec(text ?? "");
  if (!match || !URL.canParse(match[0])) return null;
  const url = new URL(match[0]);
  if (url.username || url.password) return null;
  for (const key of [...url.searchParams.keys()]) if (/^(?:utm_|fbclid$|gclid$|igshid$)/i.test(key)) url.searchParams.delete(key);
  url.hash = "";
  return url.href.length <= 500 ? url.href : null;
}
