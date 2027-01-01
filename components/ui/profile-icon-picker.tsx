"use client";

import { useEffect, useId, useRef, useState } from "react";
import { PersonAvatar } from "@/components/ui/person-avatar";
import { formatAvatar, hairColors, hairStyles, iconText, parseAvatar, skinColors, type HairStyle } from "@/lib/avatars";
import { cn } from "@/lib/utils";

const symbols = [
  "👶", "🦊", "🐱", "🐶", "🐰", "🐻", "🐼", "🐯", "🦁", "🐸", "🐵", "🐧", "🦄", "🦖", "🐢", "🐬", "🦋",
  "⚽", "🎸", "🎮", "🚀", "🌈", "🌸", "⭐", "👑",
];
const groups = [{ key: "f", label: "Damen und Mädchen" }, { key: "m", label: "Herren und Jungen" }] as const;
const tile = "grid cursor-pointer place-items-center rounded-xl border border-slate-200 bg-white transition hover:bg-slate-50 aria-pressed:border-emerald-600 aria-pressed:bg-emerald-100 aria-pressed:ring-2 aria-pressed:ring-emerald-600";

/** Ein Kürzel, das es nicht mehr gibt, zählt als leer. Sonst ließe sich das Profil nicht mehr speichern. */
function startOf(value?: string | null) {
  const avatar = parseAvatar(value);
  return { style: avatar?.style ?? null, hair: avatar?.hair ?? "brown", skin: avatar?.skin ?? "light", beard: avatar?.beard ?? false, symbol: avatar || !iconText(value) ? "" : value ?? "" } as const;
}
type Choice = Omit<ReturnType<typeof startOf>, "style" | "symbol"> & { style: HairStyle | null; symbol: string };

function Swatches<T extends string>({ label, options, value, onPick }: { label: string; options: ReadonlyArray<{ key: T; label: string; hex: string }>; value: T; onPick: (key: T) => void }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id}>
      <p id={id} className="mb-1 text-xs text-slate-600">{label}: <strong className="text-slate-800">{options.find(({ key }) => key === value)?.label}</strong></p>
      <div className="flex flex-wrap gap-1.5">
        {options.map((option) => (
          <button key={option.key} type="button" title={option.label} aria-label={option.label} aria-pressed={option.key === value} onClick={() => onPick(option.key)} className={cn(tile, "size-11")}>
            <span aria-hidden="true" className="size-6 rounded-full border border-black/15" style={{ backgroundColor: option.hex }} />
          </button>
        ))}
      </div>
    </div>
  );
}

/** Person zusammenstellen oder ein Symbol wählen. Ohne Auswahl bleibt das Feld leer und der Server nimmt sein Standardsymbol. */
export function ProfileIconPicker({ name, value, hint }: { name: string; value?: string | null; hint?: string }) {
  const [choice, setChoice] = useState<Choice>(() => startOf(value));
  const field = useRef<HTMLInputElement>(null);
  const change = (next: Partial<Choice>) => setChoice((current) => ({ ...current, ...next }));

  // Nach dem Speichern leert React das Formular. Sonst bekäme das nächste Profil dieselbe Person vorgeschlagen.
  useEffect(() => {
    const form = field.current?.form;
    const reset = () => setChoice(startOf(value));
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, [value]);

  const { style, hair, skin, beard, symbol } = choice;
  // Früher gewählte Symbole, die nicht mehr in der Liste stehen, bleiben wählbar.
  const shownSymbols = value && iconText(value) && !parseAvatar(value) && !symbols.includes(value) ? [value, ...symbols] : symbols;
  return (
    <fieldset className="grid min-w-0 gap-3">
      <legend className="mb-1.5 text-sm font-medium text-slate-800">Symbol</legend>
      <input ref={field} type="hidden" name={name} value={style ? formatAvatar({ style, hair, skin, beard }) : symbol} />
      <Swatches label="Haarfarbe" options={hairColors} value={hair} onPick={(key) => change({ hair: key })} />
      <Swatches label="Hautfarbe" options={skinColors} value={skin} onPick={(key) => change({ skin: key })} />
      {groups.map((group) => (
        <div key={group.key} role="group" aria-label={group.label}>
          <div className="mb-1 flex min-h-6 flex-wrap items-center justify-between gap-x-3">
            <p className="text-xs text-slate-600">{group.label}</p>
            {group.key === "m" ? <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-slate-800"><input type="checkbox" checked={beard} onChange={(event) => change({ beard: event.target.checked })} className="size-5 accent-emerald-600" />mit Bart</label> : null}
          </div>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(3.5rem,1fr))] gap-1.5">
            {hairStyles.filter((option) => option.group === group.key).map((option) => (
              <button key={option.key} type="button" title={option.label} aria-label={option.label} aria-pressed={option.key === style} onClick={() => change({ style: option.key, symbol: "" })} className={cn(tile, "h-16")}>
                <PersonAvatar avatar={{ style: option.key, hair, skin, beard: beard && group.key === "m" }} className="h-14 w-12" />
              </button>
            ))}
          </div>
        </div>
      ))}
      <div role="group" aria-label="Tiere und Symbole">
        <p className="mb-1 text-xs text-slate-600">Tiere und Symbole</p>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-1.5">
          {shownSymbols.map((option) => <button key={option} type="button" aria-pressed={!style && option === symbol} onClick={() => change({ style: null, symbol: option })} className={cn(tile, "h-11 text-2xl leading-none")}>{option}</button>)}
        </div>
      </div>
      {hint ? <p className="text-xs text-slate-500">{hint}</p> : null}
    </fieldset>
  );
}
