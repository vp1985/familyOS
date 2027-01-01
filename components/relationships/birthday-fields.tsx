import { FormField, SelectField } from "@/components/ui/form-field";

const months = Array.from({ length: 12 }, (_, month) => new Intl.DateTimeFormat("de-DE", { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2000, month, 1))));

export function BirthdayFields({ day, month, year, required = false }: { day?: number | null; month?: number | null; year?: number | null; required?: boolean }) {
  return (
    <div className="grid gap-1.5">
      <div className="grid grid-cols-[4.5rem_minmax(0,1fr)_6rem] gap-3">
        <FormField label="Tag" name="day" type="number" inputMode="numeric" min={1} max={31} defaultValue={day ?? ""} required={required} />
        <SelectField label="Monat" name="month" defaultValue={month ?? ""} required={required}>
          <option value="" disabled={required}>{required ? "wählen" : "–"}</option>
          {months.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}
        </SelectField>
        <FormField label="Jahr" name="year" type="number" inputMode="numeric" min={1900} max={new Date().getFullYear()} defaultValue={year ?? ""} placeholder="offen" />
      </div>
      <p className="text-xs text-slate-500">Ohne Jahr erscheint der Geburtstag ohne Alter.</p>
    </div>
  );
}
