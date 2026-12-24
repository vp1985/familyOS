import { redirect } from "next/navigation";

/** Änderungen laufen immer mit familyId im Filter. Trifft der Filter nichts, gehört der Eintrag nicht zur Familie. */
export function requireOneChanged(result: { count: number }, path: string) {
  if (result.count !== 1) redirect(`${path}?error=not-found`);
}
