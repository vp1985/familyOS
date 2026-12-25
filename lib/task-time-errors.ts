import { redirect } from "next/navigation";
import { TaskTimeError } from "@/lib/task-time-store";

/** Führt eine Aktion aus und zeigt fachliche Fehler als Hinweis auf der Seite, von der sie kam. */
export async function runOrRedirect<T>(path: string, action: () => Promise<T>): Promise<T> {
  try {
    return await action();
  } catch (error) {
    if (!(error instanceof TaskTimeError)) throw error;
    // Der Pfad kommt aus einer gebundenen Aktion und könnte verändert sein, daher nur Ziele innerhalb der App.
    redirect(`${/^\/app(\/[\w-]+)*$/.test(path) ? path : "/app"}?error=${error.code}`);
  }
}
