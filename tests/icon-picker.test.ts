import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { IconPicker } from "@/components/ui/icon-picker";
import { MemberIcon } from "@/components/ui/member-icon";
import { ProfileIconPicker } from "@/components/ui/profile-icon-picker";
import { formatAvatar, hairColors, hairStyles, iconText, parseAvatar, skinColors } from "@/lib/avatars";
import { parseFamilyMemberEditInput, parseFamilyMemberInput } from "@/lib/family-members";

const profile = (value?: string | null) => renderToStaticMarkup(createElement(ProfileIconPicker, { name: "icon", value }));
const sent = (html: string) => /<input type="hidden" name="icon" value="([^"]*)"/.exec(html)?.[1];

test("ohne Symbol ist nichts vorgewählt und der Server nimmt den Standard", () => {
  assert.equal(sent(profile()), "");
  for (const icon of [undefined, ""]) assert.deepEqual(parseFamilyMemberInput({ name: "Mika", role: "child", icon }), { name: "Mika", role: "child", color: null, icon: "🧒" });
});

test("das gespeicherte Symbol ist vorgewählt, auch ein früheres", () => {
  for (const icon of ["🦊", "🧇", "👧🏻", "avatar:f-braid:blond:brown", "avatar:m-part:gray:brown:beard"]) assert.equal(sent(profile(icon)), icon);
  assert.match(profile("👧🏻"), /aria-pressed="true"[^>]*>👧🏻</);
});

test("jede Kombination lässt sich speichern, zeichnen und als Text zeigen", () => {
  for (const { key: style } of hairStyles) for (const { key: hair } of hairColors) for (const { key: skin } of skinColors) for (const beard of [false, true]) {
    const icon = formatAvatar({ style, hair, skin, beard });
    assert.deepEqual(parseAvatar(icon), { style, hair, skin, beard: beard && style.startsWith("m-") });
    assert.equal((parseFamilyMemberEditInput({ name: "Mika", icon }, "child") as { icon: string }).icon, icon);
    assert.ok(!iconText(icon)?.includes("avatar"));
    assert.match(renderToStaticMarkup(createElement(MemberIcon, { icon })), /^<svg/);
  }
  assert.equal(iconText("avatar:f-open:blond:light"), "👱🏻‍♀️");
  assert.equal(iconText("🦊"), "🦊");
});

test("erfundene Kürzel werden abgelehnt und nie angezeigt", () => {
  for (const icon of ["avatar:", "avatar:x:blond:light", "avatar:f-open:blond:dark", "avatar:f-open:blond:light:beard", "avatar:m-part:gray:brown:beard:x", "avatar:toString:blond:light"]) {
    assert.deepEqual(parseFamilyMemberInput({ name: "Mika", icon }), { success: false }, icon);
    assert.equal(renderToStaticMarkup(createElement(MemberIcon, { icon })), "👤");
    assert.equal(sent(profile(icon)), "");
    assert.ok(!profile(icon).includes("avatar:"));
  }
});

test("Badges: das gespeicherte Symbol ist vorgewählt, jedes kommt einmal vor", () => {
  const html = renderToStaticMarkup(createElement(IconPicker, { name: "icon", value: "🧇" }));
  assert.match(html, /<input[^>]*checked=""[^>]*value="🧇"/);
  const values = [...html.matchAll(/value="([^"]*)"/g)].map((match) => match[1]);
  assert.equal(new Set(values).size, values.length);
});

test("Symbole von Personen laufen überall über MemberIcon oder iconText", () => {
  const files = ["app", "components"].flatMap((root) => readdirSync(root, { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".tsx")).map((file) => `${root}/${file}`));
  const raw = files.filter((file) => /[{(]\s*[\w.]*(member|child|person|entry)\.icon\s*(\?\?|\}\s*[^/\s>])/.test(readFileSync(file, "utf8").replaceAll(/icon=\{[^}]*\}/g, "")));
  assert.deepEqual(raw, []);
});
