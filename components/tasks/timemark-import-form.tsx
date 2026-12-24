"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FormField, SelectField, TextareaField } from "@/components/ui/form-field";
import { Hint, Panel } from "@/components/ui/page";
import { formatInstant } from "@/lib/local-time";
import { MAX_TIMEMARK_SESSIONS, readTimeMarkExport, timeMarkPeriod, type TimeMarkSession } from "@/lib/timemark-format";

type Task = { id: string; person: string; label: string };

function durationLabel(ms: number) {
  const minutes = Math.round(ms / 60_000);
  return minutes < 1 ? "unter 1 Min." : `${minutes} Min.`;
}

/** Vorschau im Browser: Nur ausgewählte Sitzungen gehen an den Server, der alles noch einmal prüft. */
export function TimeMarkImportForm({ action, tasks, importedIds }: { action: (formData: FormData) => Promise<void>; tasks: Task[]; importedIds: string[] }) {
  const [sessions, setSessions] = useState<TimeMarkSession[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const people = [...new Set(tasks.map((task) => task.person))];

  const read = (text: string) => {
    setChosen({});
    setSessions([]);
    if (!text.trim()) return setMessage(null);
    const result = readTimeMarkExport(text);
    if (!result) return setMessage("Das ist kein TimeMark-Inhalt. Bitte die JSON-Datei der Sitzungen wählen.");
    const fresh = result.sessions.filter((session) => !importedIds.includes(session.id));
    const known = result.sessions.length - fresh.length;
    setSessions(fresh.slice(0, MAX_TIMEMARK_SESSIONS));
    setMessage([
      fresh.length > MAX_TIMEMARK_SESSIONS ? `${fresh.length} neue Sitzungen, die neuesten ${MAX_TIMEMARK_SESSIONS} werden gezeigt.` : `${fresh.length} neue Sitzungen.`,
      known ? `${known} schon übernommen.` : "",
      result.skipped ? `${result.skipped} übersprungen (nicht abgeschlossen, Schachuhr, unter 1 Sekunde oder über 24 Stunden).` : "",
    ].filter(Boolean).join(" "));
  };

  const items = sessions.filter((session) => chosen[session.id]).map((session) => ({ taskOccurrenceId: chosen[session.id], session }));

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[24rem_minmax(0,1fr)]">
      <Panel title="1. Sitzungen laden">
        <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-600">
          <li>In TimeMark anmelden.</li>
          <li>Im selben Browser hinter die TimeMark-Adresse <code className="break-all">/api/time-tools/sessions?status=COMPLETED</code> setzen und öffnen.</li>
          <li>Die Seite als Datei speichern oder den Inhalt kopieren.</li>
        </ol>
        <FormField label="Datei" type="file" accept=".json,.txt,application/json" className="py-2" onChange={async (event) => { const file = event.target.files?.[0]; if (file) read(await file.text()); }} />
        <TextareaField label="Oder Inhalt einfügen" onChange={(event) => read(event.target.value)} />
        {message ? <p role="status" className="text-sm font-medium text-slate-700">{message}</p> : null}
      </Panel>

      <Panel title="2. Aufgaben zuordnen" badge={sessions.length}>
        {tasks.length === 0 ? <Hint>Lege zuerst eine Aufgabe an, der die Zeit gehören soll.</Hint> : null}
        {sessions.length === 0 ? <Hint>Hier erscheinen die neuen Sitzungen.</Hint> : null}
        {sessions.map((session) => (
          <div key={session.id} className="grid gap-2 rounded-xl bg-slate-50 p-3 text-sm sm:grid-cols-2 sm:items-center">
            <div className="min-w-0">
              <strong className="break-words">{session.name}</strong>
              <p className="text-xs text-slate-500">{formatInstant(timeMarkPeriod(session).startedAt)} · {durationLabel(session.state.elapsedMs)}</p>
            </div>
            <SelectField label="Aufgabe" value={chosen[session.id] ?? ""} onChange={(event) => setChosen({ ...chosen, [session.id]: event.target.value })}>
              <option value="">Nicht übernehmen</option>
              {people.map((person) => (
                <optgroup key={person} label={person}>
                  {tasks.filter((task) => task.person === person).map((task) => <option key={task.id} value={task.id}>{person}: {task.label}</option>)}
                </optgroup>
              ))}
            </SelectField>
          </div>
        ))}
        {sessions.length > 0 ? (
          <form action={action}>
            <input type="hidden" name="items" value={JSON.stringify(items)} />
            <Button type="submit" disabled={items.length === 0}>{items.length === 1 ? "1 Zeit übernehmen" : `${items.length} Zeiten übernehmen`}</Button>
          </form>
        ) : null}
      </Panel>
    </div>
  );
}
