export const shoppingSections = [
  { key: "PRODUCE", label: "Obst & Gemüse", icon: "🥕" },
  { key: "BAKERY", label: "Brot & Backwaren", icon: "🥖" },
  { key: "MEAT", label: "Fleisch & Fisch", icon: "🥩" },
  { key: "DAIRY", label: "Kühlregal", icon: "🧀" },
  { key: "FROZEN", label: "Tiefkühl", icon: "🧊" },
  { key: "PANTRY", label: "Vorrat", icon: "🥫" },
  { key: "SNACKS", label: "Süßes & Snacks", icon: "🍫" },
  { key: "DRINKS", label: "Getränke", icon: "🧃" },
  { key: "DRUGSTORE", label: "Drogerie", icon: "🧴" },
  { key: "HOUSEHOLD", label: "Haushalt", icon: "🧽" },
  { key: "OTHER", label: "Sonstiges", icon: "🛒" },
] as const;

export type ShoppingSectionKey = (typeof shoppingSections)[number]["key"];

const keywords: Partial<Record<ShoppingSectionKey, string>> = {
  PRODUCE: "apfel äpfel banane birne traube beere beeren zitrone limette orange mandarine melone kiwi mango ananas pfirsich pflaume kirsche tomate tomaten gurke paprika salat zwiebel zwiebeln knoblauch kartoffel kartoffeln möhre möhren karotte karotten zucchini aubergine brokkoli blumenkohl kohl kohlrabi spinat lauch porree sellerie champignon champignons pilze kürbis avocado ingwer radieschen basilikum petersilie schnittlauch obst gemüse",
  BAKERY: "brot brötchen toast baguette croissant brezel brezeln kuchen fladenbrot wrap wraps",
  MEAT: "fleisch hackfleisch hack hähnchen huhn pute rind schwein schnitzel steak wurst würstchen schinken salami speck fisch lachs thunfisch garnelen",
  DAIRY: "milch butter margarine käse joghurt jogurt quark sahne schmand frischkäse mozzarella parmesan feta ei eier tofu hefe pudding",
  FROZEN: "tiefkühl tk pizza eis pommes fischstäbchen",
  PANTRY: "nudeln spaghetti pasta reis mehl zucker salz pfeffer öl essig sauce soße ketchup senf mayo mayonnaise brühe linsen bohnen kichererbsen mais müsli haferflocken cornflakes honig marmelade nutella passata tomatenmark gewürz backpulver konserve suppe",
  SNACKS: "schokolade kekse chips gummibärchen bonbons nüsse riegel salzstangen süßigkeiten",
  DRINKS: "wasser saft saftschorle schorle limo limonade cola bier wein sekt kaffee tee kakao sprudel",
  DRUGSTORE: "shampoo duschgel seife zahnpasta zahnbürste zahnbürsten deo creme sonnencreme windeln feuchttücher taschentücher toilettenpapier klopapier pflaster rasierer watte",
  HOUSEHOLD: "waschmittel spülmittel spültabs weichspüler müllbeutel küchenrolle backpapier alufolie frischhaltefolie schwamm schwämme putzmittel reiniger batterien glühbirne glühbirnen kerzen servietten",
};

const keywordList = Object.entries(keywords).flatMap(([section, words]) => words.split(" ").map((word) => ({ section: section as ShoppingSectionKey, word })));

/** Bei zusammengesetzten Wörtern zählt der hintere Teil: Apfelsaft ist ein Getränk, kein Obst. Obst und Gemüse aus Dose oder Glas ist Vorrat. */
export function guessShoppingSection(name: string, quantity: string | null = null): ShoppingSectionKey {
  const words = name.toLocaleLowerCase("de-DE").split(/[^a-zäöüß]+/).filter(Boolean);
  if (words.includes("tk") || words.some((word) => word.startsWith("tiefkühl"))) return "FROZEN";

  let best: { section: ShoppingSectionKey; end: number; length: number } | null = null;
  words.forEach((word, index) => {
    for (const entry of keywordList) {
      const position = entry.word.length <= 3 ? (word === entry.word ? 0 : -1) : word.lastIndexOf(entry.word);
      if (position < 0) continue;
      const end = index * 1000 + position + entry.word.length;
      if (!best || end > best.end || (end === best.end && entry.word.length > best.length)) best = { section: entry.section, end, length: entry.word.length };
    }
  });
  const section = (best as { section: ShoppingSectionKey } | null)?.section ?? "OTHER";
  return section === "PRODUCE" && quantity && /dose|glas|gläser/i.test(quantity) ? "PANTRY" : section;
}

export type ShoppingLine = { name: string; quantity: string | null };

const unit = "(?:kg|g|mg|l|ml|cl|liter|gramm|kilo|stück|stk\\.?|packungen|packung|pck\\.?|pkg\\.?|dosen|dose|flaschen|flasche|gläser|glas|becher|beutel|bund|netz|kisten|kiste|kästen|kasten|tüten|tüte|el|tl|prisen|prise|zehen|zehe|scheiben|scheibe|rollen|rolle|x)";
const quantityPattern = new RegExp(`^((?:ca\\.\\s*)?\\d+(?:[.,/]\\d+)?(?:-\\d+(?:[.,]\\d+)?)?(?:\\s*${unit}(?=\\s))?)\\s+(.+)$`, "i");

export function parseShoppingLine(line: string): ShoppingLine | null {
  const text = line.trim().replace(/^[-*•]\s*/, "").replace(/\s+/g, " ");
  const match = quantityPattern.exec(text);
  const name = (match ? match[2] : text).slice(0, 80).trim();
  return name ? { name, quantity: match ? match[1].slice(0, 40) : null } : null;
}

export const shoppingNameKey = (name: string) => name.trim().toLocaleLowerCase("de-DE");

/** Eine Angabe pro Zeile oder mit Komma getrennt; „1,5 l Milch“ bleibt zusammen. Doppelte Namen werden zusammengefasst. */
export function parseShoppingLines(text: string, limit = 50): ShoppingLine[] {
  const lines = new Map<string, ShoppingLine>();
  for (const part of text.split(/[\n;]|,(?!\d)/)) {
    const line = parseShoppingLine(part);
    if (!line) continue;
    const key = shoppingNameKey(line.name);
    const existing = lines.get(key);
    if (existing) existing.quantity = [existing.quantity, line.quantity].filter(Boolean).join(" + ").slice(0, 40) || null;
    else if (lines.size < limit) lines.set(key, line);
  }
  return [...lines.values()];
}

export function groupShoppingItems<T extends { section: ShoppingSectionKey }>(items: T[]) {
  return shoppingSections.map((section) => ({ ...section, items: items.filter((item) => item.section === section.key) })).filter((group) => group.items.length > 0);
}
