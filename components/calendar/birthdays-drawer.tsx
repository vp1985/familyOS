import Link from "next/link";
import { deleteBirthdayAction, saveBirthdayAction } from "@/app/app/calendar/actions";
import { BirthdayFields } from "@/components/relationships/birthday-fields";
import { PersonPicker } from "@/components/relationships/person-picker";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Drawer } from "@/components/ui/drawer";
import { Hint } from "@/components/ui/page";
import type { sortByNextBirthday } from "@/lib/birthdays";

type Entry = ReturnType<typeof sortByNextBirthday>[number];

export function BirthdaysDrawer({ birthdays, people }: { birthdays: Entry[]; people: Array<{ id: string; name: string }> }) {
  return (
    <Drawer label="Geburtstage" title="Geburtstage" variant="secondary">
      <div className="grid gap-5">
        <form action={saveBirthdayAction.bind(null, null)} className="grid gap-4">
          <PersonPicker people={people} />
          <BirthdayFields required />
          <Button type="submit">Geburtstag eintragen</Button>
        </form>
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
                      <form action={saveBirthdayAction.bind(null, birthday.id)} className="grid gap-4">
                        <BirthdayFields day={birthday.day} month={birthday.month} year={birthday.year} required />
                        <Button type="submit">Änderung speichern</Button>
                      </form>
                      <form action={deleteBirthdayAction.bind(null, birthday.id)}><ConfirmButton question={`Geburtstag von „${birthday.name}“ entfernen? Die Person bleibt unter Beziehungen.`}>Geburtstag entfernen</ConfirmButton></form>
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
