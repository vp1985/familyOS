"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <div className="mx-auto max-w-lg">
      <EmptyState title="Etwas ist schiefgelaufen" description="Die Seite konnte nicht geladen werden." action={<Button onClick={retry}>Erneut versuchen</Button>} />
    </div>
  );
}
