import { memberColorKeys, memberColors } from "@/lib/member-colors";
import { cn } from "@/lib/utils";

export function ColorPicker({ name, value, hint }: { name: string; value?: string | null; hint?: string }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-sm font-medium text-slate-800">Farbe im Kalender</legend>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-1.5">
        {memberColorKeys.map((key) => (
          <label key={key} title={memberColors[key].label} className="relative grid h-11 cursor-pointer place-items-center rounded-xl border border-slate-200 bg-white transition hover:bg-slate-50 has-checked:border-slate-950 has-checked:ring-2 has-checked:ring-slate-950 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-emerald-600">
            <input type="radio" name={name} value={key} aria-label={memberColors[key].label} defaultChecked={key === value} className="absolute inset-0 cursor-pointer opacity-0" />
            <span aria-hidden="true" className={cn("size-6 rounded-full", memberColors[key].dot)} />
          </label>
        ))}
      </div>
      {hint ? <p className="mt-1.5 text-xs text-slate-500">{hint}</p> : null}
    </fieldset>
  );
}
