"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FormField, TextareaField } from "@/components/ui/form-field";
import { parseTimetable, schoolWeekdays, type SchoolDayInput } from "@/lib/timetable-input";

/** Prüft vor dem Absenden, damit bei einem Fehler keine ganze Woche verloren geht. */
export function TimetableForm({ days, action }: { days: SchoolDayInput[]; action: (formData: FormData) => Promise<void> }) {
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      action={action}
      onSubmit={(event) => {
        const result = parseTimetable(new FormData(event.currentTarget));
        setError("error" in result ? result.error : null);
        if (!("error" in result)) return;
        event.preventDefault();
        event.stopPropagation(); // Sonst schließt sich das Fenster.
      }}
      className="grid gap-4"
    >
      <p className="text-sm text-slate-600">Ein leerer Tag ist schulfrei.</p>
      {schoolWeekdays.map(([weekday, label]) => {
        const day = days.find((entry) => entry.weekday === weekday);
        return (
          <fieldset key={weekday} className="grid min-w-0 gap-3 rounded-2xl bg-slate-50 p-3">
            <legend className="sr-only">{label}</legend>
            <p aria-hidden="true" className="font-semibold">{label}</p>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Beginn" name={`start-${weekday}`} type="time" defaultValue={day?.startTime} />
              <FormField label="Ende" name={`end-${weekday}`} type="time" defaultValue={day?.endTime} />
            </div>
            <TextareaField label="Fächer (je Zeile eins)" name={`subjects-${weekday}`} rows={4} placeholder={"Mathe\nDeutsch"} defaultValue={day?.subjects.join("\n")} />
            <FormField label="Mitnehmen (optional)" name={`bring-${weekday}`} maxLength={200} placeholder="z. B. Sportzeug" defaultValue={day?.bring ?? undefined} />
          </fieldset>
        );
      })}
      {error ? <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-800">{error}</p> : null}
      <Button type="submit">Stundenplan speichern</Button>
    </form>
  );
}
