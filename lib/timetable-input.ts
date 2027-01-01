/** Ohne Datenbank, damit das Formular im Browser dieselben Regeln prüft wie der Server. */
export const schoolWeekdays = [[1, "Montag"], [2, "Dienstag"], [3, "Mittwoch"], [4, "Donnerstag"], [5, "Freitag"]] as const;

export type SchoolDayInput = { weekday: number; startTime: string; endTime: string; subjects: string[]; bring: string | null };

const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Ein ganz leerer Tag ist schulfrei, ein halb ausgefüllter ein Fehler. */
export function parseTimetable(formData: FormData): { days: SchoolDayInput[] } | { error: string } {
  const text = (name: string) => formData.get(name)?.toString().trim() ?? "";
  const days: SchoolDayInput[] = [];
  for (const [weekday, label] of schoolWeekdays) {
    const startTime = text(`start-${weekday}`);
    const endTime = text(`end-${weekday}`);
    const subjects = text(`subjects-${weekday}`).split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    const bring = text(`bring-${weekday}`);
    if (!startTime && !endTime && subjects.length === 0 && !bring) continue;
    if (!timePattern.test(startTime) || !timePattern.test(endTime)) return { error: `${label}: Bitte Beginn und Ende angeben.` };
    if (endTime <= startTime) return { error: `${label}: Das Ende muss nach dem Beginn liegen.` };
    if (subjects.length > 15 || subjects.some((subject) => subject.length > 60)) return { error: `${label}: Höchstens 15 Fächer mit je 60 Zeichen.` };
    if (bring.length > 200) return { error: `${label}: „Mitnehmen“ darf höchstens 200 Zeichen haben.` };
    days.push({ weekday, startTime, endTime, subjects, bring: bring || null });
  }
  return { days };
}
