import { z } from "zod";

/**
 * Liest, was TimeMark unter /api/time-tools/sessions ausgibt. Ohne Datenbank, damit die Vorschau im Browser
 * und die Prüfung auf dem Server dieselben Regeln nutzen.
 */

const MAX_WORKED_MS = 24 * 60 * 60 * 1000;
export const MAX_TIMEMARK_SESSIONS = 100;

// Unbekannte Felder verwirft zod, z. B. Beträge. Schachuhren sind keine Arbeitszeit.
const sessionSchema = z.object({
  id: z.string().trim().min(1).max(200),
  name: z.string().trim().min(1).max(200),
  state: z.object({
    kind: z.enum(["STOPWATCH", "COUNTDOWN", "INTERVAL"]),
    status: z.literal("COMPLETED"),
    elapsedMs: z.number().int().min(1000).max(MAX_WORKED_MS),
  }),
  createdAt: z.iso.datetime({ offset: true }),
  updatedAt: z.iso.datetime({ offset: true }),
});

/** Die geprüften Felder einer TimeMark-Sitzung, so wie der Browser sie an den Server schickt. */
export type TimeMarkSession = z.infer<typeof sessionSchema>;

/** Gibt null zurück, wenn die Sitzung nicht abgeschlossen oder nicht plausibel ist. */
export function parseTimeMarkSession(input: unknown, now = new Date()): TimeMarkSession | null {
  const parsed = sessionSchema.safeParse(input);
  if (!parsed.success) return null;
  const { startedAt, endedAt } = timeMarkPeriod(parsed.data);
  return Date.parse(parsed.data.updatedAt) < startedAt.getTime() || endedAt > now ? null : parsed.data;
}

/** Läuft ein Countdown von selbst ab, bleibt updatedAt in TimeMark auf der letzten Aktion stehen. Dann zählt Beginn plus Dauer. */
export function timeMarkPeriod(session: TimeMarkSession) {
  const startedAt = new Date(session.createdAt);
  const endedAt = new Date(Math.max(Date.parse(session.updatedAt), startedAt.getTime() + session.state.elapsedMs));
  return { startedAt, endedAt };
}

/** Nimmt eine Liste, eine einzelne Sitzung oder die ganze TimeMark-Datei. Neueste zuerst; null, wenn es kein TimeMark-Inhalt ist. */
export function readTimeMarkExport(text: string, now = new Date()): { sessions: TimeMarkSession[]; skipped: number } | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null) return null;
  const list = Array.isArray(data) ? data : "timerSessions" in data ? data.timerSessions : "state" in data ? [data] : null;
  if (!Array.isArray(list)) return null;
  const sessions = new Map<string, TimeMarkSession>();
  let skipped = 0;
  for (const item of list) {
    const session = parseTimeMarkSession(item, now);
    if (session) sessions.set(session.id, session);
    else skipped += 1;
  }
  return { sessions: [...sessions.values()].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)), skipped };
}
