import Link from "next/link";
import { deleteBirthdayAction, saveBirthdayAction } from "@/app/app/calendar/actions";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Drawer } from "@/components/ui/drawer";
import { FormField, SelectField } from "@/components/ui/form-field";
import { Hint } from "@/components/ui/page";
import type { sortByNextBirthday } from "@/lib/birthdays";

type Entry = ReturnType<typeof sortByNextBirthday>[number];

const months = Array.from({ length: 12 }, (_, month) => new Intl.DateTimeFormat("de-DE", { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2000, month, 1))));

function BirthdayForm({ birthday }: { birthday?: Entry }) {
  return (
    <form action={saveBirthdayAction.bind(null, birthday?.id ?? null)} className="grid gap-4">
      <FormField label="Name" name="name" placeholder="z. B. Oma Inge" defaultValue={birthday?.name} minLength={2} maxLength={60} required />
      <div className="grid grid-cols-[4.5rem_minmax(0,1fr)_6rem] gap-3">
        <FormField label="Tag" name="day" type="number" inputMode="numeric" min={1} max={31} defaultValue={birthday?.day} required />
        <SelectField label="Monat" name="month" defaultValue={birthday?.month ?? ""} required>
          <option value="" disabled>wählen</option>
          {months.map((month, index) => <option key={month} value={index + 1}>{month}</option>)}
        </SelectField>
        <FormField label="Jahr" name="year" type="number" inputMode="numeric" min={1900} max={new Date().getFullYear()} defaultValue={birthday?.year ?? ""} placeholder="offen" />
      </div>
      <p className="-mt-2 text-xs text-slate-500">Ohne Jahr erscheint der Geburtstag ohne Alter.</p>
      <Button type="submit">{birthday ? "Änderung speichern" : "Geburtstag eintragen"}</Button>
    </form>
  );
}

export function BirthdaysDrawer({ birthdays }: { birthdays: Entry[] }) {
  return (
    <Drawer label="Geburtstage" title="Geburtstage" variant="secondary">
      <div className="grid gap-5">
        <BirthdayForm />
        {birthdays.length === 0 ? <Hint>Noch keine Geburtstage. Für Familienmitglieder zählt der Geburtstag im Profil.</Hint> : null}
        {birthdays.length > 0 ? (
          <ul aria-label="Eingetragene Geburtstage" className="grid gap-2">
            {birthdays.map((birthday) => (
              <li key={birthday.id} className="rounded-2xl bg-slate-50 p-3 text-sm">
                <p className="font-semibold break-words">🎂 {birthday.title}</p>
                <p className="text-xs text-slate-600">{new Intl.DateTimeFormat("de-DE", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(birthday.next)}</p>
                {birthday.fromProfile ? <Link href="/app/family" className="mt-1 inline-block py-1 text-xs font-semibold text-emerald-700 hover:underline">Im Profil ändern</Link> : (
                  <details className="mt-1">
                    <summary className="cursor-pointer py-1 text-xs font-semibold text-emerald-700">Bearbeiten</summary>
                    <div className="mt-2 grid gap-3">
                      <BirthdayForm birthday={birthday} />
                      <form action={deleteBirthdayAction.bind(null, birthday.id)}><ConfirmButton question={`Geburtstag von „${birthday.name}“ löschen?`}>Löschen</ConfirmButton></form>
                    </div>
                  </details>
                )}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </Drawer>
  );
}
