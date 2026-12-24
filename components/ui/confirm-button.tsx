"use client";

import { Button } from "@/components/ui/button";

/** Absende-Knopf für Aktionen, die sich nicht zurücknehmen lassen. */
export function ConfirmButton({ question, ...props }: { question: string } & React.ComponentProps<typeof Button>) {
  return <Button type="submit" variant="ghost" size="sm" {...props} onClick={(event) => { if (!window.confirm(question)) event.preventDefault(); }} />;
}
