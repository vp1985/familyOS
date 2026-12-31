const profileIcons = [
  "👧", "👦", "👧🏻", "👦🏻", "👱‍♀️", "👱", "👩", "👨", "👩‍🦰", "👨‍🦰", "👩‍🦱", "👨‍🦱", "🧔", "👵", "👴", "👶",
  "🦊", "🐱", "🐶", "🐰", "🐻", "🐼", "🐯", "🦁", "🐸", "🐵", "🐧", "🦄", "🦖", "🐢", "🐬", "🦋",
  "⚽", "🎸", "🎮", "🚀", "🌈", "🌸", "⭐", "👑",
];
const badgeIcons = ["🏅", "🏆", "🥇", "⭐", "🌟", "👑", "💪", "❤️", "🎉", "🚀", "🧹", "🍽️", "📚", "🧮", "🎨", "🎵", "⚽", "🚲", "🌱", "🐾", "🤝", "😇", "🦸", "🔥"];

/** Symbolauswahl per Tippen, ohne Emoji-Tastatur. Ohne Auswahl bleibt das Feld leer und der Server nimmt sein Standardsymbol. */
export function IconPicker({ name, label = "Icon", kind, value, hint }: {
  name: string;
  label?: string;
  kind: "profile" | "badge";
  value?: string | null;
  hint?: string;
}) {
  const icons = kind === "profile" ? profileIcons : badgeIcons;
  // Früher frei eingetippte Symbole bleiben wählbar.
  const options = value && !icons.includes(value) ? [value, ...icons] : icons;
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-sm font-medium text-slate-800">{label}</legend>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-1.5">
        {options.map((icon) => (
          <label key={icon} className="relative grid h-11 cursor-pointer place-items-center rounded-xl border border-slate-200 bg-white text-2xl leading-none transition hover:bg-slate-50 has-checked:border-emerald-600 has-checked:bg-emerald-100 has-checked:ring-2 has-checked:ring-emerald-600 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-emerald-600">
            <input type="radio" name={name} value={icon} defaultChecked={icon === value} className="absolute inset-0 cursor-pointer opacity-0" />
            {icon}
          </label>
        ))}
      </div>
      {hint ? <p className="mt-1.5 text-xs text-slate-500">{hint}</p> : null}
    </fieldset>
  );
}
