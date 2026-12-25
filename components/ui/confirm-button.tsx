"use client";

import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";

const subscribe = () => () => undefined;

/**
 * Absende-Knopf für Aktionen, die sich nicht zurücknehmen lassen.
 * Bis React die Seite übernommen hat, gibt es keine Rückfrage. Solange sendet der Knopf auch nicht ab.
 */
export function ConfirmButton({ question, ...props }: { question: string } & Omit<React.ComponentProps<typeof Button>, "type">) {
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  return <Button variant="ghost" size="sm" {...props} type={ready ? "submit" : "button"} onClick={(event) => { if (!window.confirm(question)) event.preventDefault(); }} />;
}
