import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { IconPicker } from "@/components/ui/icon-picker";
import { parseFamilyMemberInput } from "@/lib/family-members";

const render = (value?: string | null) => renderToStaticMarkup(createElement(IconPicker, { name: "icon", kind: "profile", value }));
const checked = (html: string) => [...html.matchAll(/<input[^>]*>/g)].map(([tag]) => tag).filter((tag) => /checked=""/.test(tag)).map((tag) => /value="([^"]*)"/.exec(tag)?.[1]);

test("ohne Icon ist nichts vorgewählt und der Server nimmt den Standard", () => {
  assert.deepEqual(checked(render()), []);
  assert.deepEqual(parseFamilyMemberInput({ name: "Mika", role: "child", icon: undefined }), { name: "Mika", role: "child", color: "emerald", icon: "🧒" });
});

test("das gespeicherte Icon ist vorgewählt, auch ein früher frei eingetipptes", () => {
  assert.deepEqual(checked(render("🦊")), ["🦊"]);
  assert.deepEqual(checked(render("🧇")), ["🧇"]);
});

test("jedes Symbol kommt nur einmal vor", () => {
  const values = [...render().matchAll(/value="([^"]*)"/g)].map((match) => match[1]);
  assert.equal(new Set(values).size, values.length);
});
