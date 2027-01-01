import assert from "node:assert/strict";
import test from "node:test";
import { parseDish } from "@/lib/dish-input";
import { parseDuration, parseRecipeLink, readRecipeFromHtml } from "@/lib/recipe-import";
import { decodeText, fetchPublicText } from "@/lib/safe-fetch";

const page = (data: unknown, attributes = 'type="application/ld+json"') => `<html><script>var x = "<b>";</script><script ${attributes}>${typeof data === "string" ? data : JSON.stringify(data)}</script></html>`;
const base = { "@context": "https://schema.org", "@type": "Recipe", name: "Testsuppe", recipeIngredient: ["500 g Kartoffeln", "Salz"], recipeInstructions: "Kochen.\nPürieren." };

test("einfaches Rezept", () => {
  assert.deepEqual(readRecipeFromHtml(page({ ...base, recipeYield: "4 Portionen", totalTime: "PT1H10M" })), {
    name: "Testsuppe", servings: 4, minutes: 70, ingredients: "500 g Kartoffeln\nSalz", steps: "Kochen.\nPürieren.", thermomixSteps: null, airfryerSteps: null, shortened: false,
  });
});

test("Rezept in @graph, mit Abschnitten, Schritten und anderen Blöcken davor", () => {
  const recipe = { ...base, "@type": ["Recipe", "NewsArticle"], recipeYield: ["6", "6 Stück"], prepTime: "PT10M", cookTime: "PT20M", totalTime: "PT0M", recipeInstructions: [
    { "@type": "HowToSection", name: "Teig", itemListElement: [{ "@type": "HowToStep", text: "1. Rühren.<br>Ruhen lassen." }, { "@type": "HowToStep", name: "Ausrollen." }] },
    { "@type": "HowToStep", text: "Backen." },
  ] };
  const html = page({ "@type": "WebSite", name: "x" }) + page({ "@graph": [{ "@type": "Organization", name: "y" }, { "@type": "WebPage", mainEntity: recipe }] }, "class=a type='application/ld+json'");
  const found = readRecipeFromHtml(html);
  assert.equal(found?.steps, "Teig:\nRühren.\nRuhen lassen.\nAusrollen.\nBacken.");
  assert.deepEqual([found?.servings, found?.minutes], [6, 30]);
});

test("fremder Inhalt kommt nur als reiner Text an", () => {
  const found = readRecipeFromHtml(page({ ...base, name: "K&uuml;rbis&amp;shy; &lt;script&gt;alert(1)&lt;/script&gt;", recipeIngredient: ["1 &frac12; TL&nbsp;Salz", "<a href='javascript:x'>2 Eier</a>", "&amp;frac14; l Milch"] }));
  assert.equal(found?.name, "Kürbis alert(1)");
  assert.equal(found?.ingredients, "1½ TL Salz\n2 Eier\n¼ l Milch");
});

test("kaputtes und fehlendes JSON", () => {
  assert.equal(readRecipeFromHtml(page('{"@type":"Recipe","name":"Brot","recipeIngredient":["1 Ei"],"recipeInstructions":"Backen\nfertig"}'))?.name, "Brot");
  for (const html of ["", "<html></html>", page("{kaputt"), page({ "@type": "Article", name: "x" }), page({ "@type": "Recipe", name: "Leer" })]) assert.equal(readRecipeFromHtml(html), null);
});

test("ein langer Absatz wird in Schritte geteilt", () => {
  const text = "Die Zwiebeln schälen und mit etwas Fett, z. B. Butter, glasig dünsten. Danach die Kartoffeln würfeln und ca. 20 Min. bei 180 °C garen lassen. Zum Schluss alles pürieren und mit Salz, Pfeffer und etwas Muskat kräftig abschmecken.";
  assert.equal(readRecipeFromHtml(page({ ...base, recipeInstructions: text }))?.steps?.split("\n").length, 3);
});

test("Thermomix und Airfryer landen beim richtigen Gerät", () => {
  const thermomix = readRecipeFromHtml(page({ ...base, recipeInstructions: ["Zwiebel 5 Sek./Stufe 5 zerkleinern."] }));
  assert.deepEqual([thermomix?.steps, thermomix?.thermomixSteps], [null, "Zwiebel 5 Sek./Stufe 5 zerkleinern."]);
  assert.equal(readRecipeFromHtml(page({ ...base, name: "Pommes aus der Heißluftfritteuse" }))?.airfryerSteps, "Kochen.\nPürieren.");
});

test("zu lange Rezepte werden so gekürzt, dass sie sich speichern lassen", () => {
  const found = readRecipeFromHtml(page({ ...base, name: "x".repeat(300), recipeIngredient: Array(200).fill("100 g sehr lange Zutat"), recipeInstructions: ["y".repeat(9000)] }));
  assert.ok(found?.shortened);
  const sent = (text: string | null) => (text ?? "").replaceAll("\n", "\r\n");
  const saved = parseDish({ name: found.name, servings: 4, ingredients: sent(found.ingredients), steps: sent(found.steps) });
  assert.deepEqual([saved?.ingredients, saved?.steps], [found.ingredients, found.steps]);
});

test("Dauer", () => {
  assert.deepEqual(["PT30M", "PT1H", "P0DT1H30M0S", "P1D", "PT0M", "30", "P9DT1H", null].map(parseDuration), [30, 60, 90, 1440, null, null, null, null]);
});

test("Links: nur http(s), ohne Anhängsel und Zugangsdaten", () => {
  assert.equal(parseRecipeLink("Schau mal: https://example.org/r/1?utm_source=app&id=2#top"), "https://example.org/r/1?id=2");
  for (const wrong of [undefined, "", "example", "javascript:alert(1)", "ftp://example.org/x", "https://name:geheim@example.org/", `https://example.org/${"x".repeat(600)}`]) assert.equal(parseRecipeLink(wrong), null, wrong);
});

test("Rezepte kommen nie aus dem Heimnetz, auch wenn Kalender das dürfen", async () => {
  process.env.FAMILYOS_ALLOW_PRIVATE_CALENDAR_HOSTS = "true";
  try {
    await assert.rejects(fetchPublicText("http://127.0.0.1:1/", "Recipe"), /Interne Adressen/);
    await assert.rejects(fetchPublicText("http://127.0.0.1:1/"), (error: Error) => !/Interne Adressen/.test(error.message));
  } finally {
    delete process.env.FAMILYOS_ALLOW_PRIVATE_CALENDAR_HOSTS;
  }
});

test("Umlaute aus älteren Seiten", () => {
  const latin = Buffer.from("<meta charset=iso-8859-1>Möhre", "latin1");
  assert.match(decodeText(latin, "text/html"), /Möhre/);
  assert.match(decodeText(Buffer.from("Möhre", "latin1"), "text/html; charset=ISO-8859-1"), /Möhre/);
  assert.match(decodeText(Buffer.from("Möhre"), "text/html; charset=quatsch"), /Möhre/);
});
