"use client";

import { useState, useTransition } from "react";
import { cn } from "@/lib/utils";

const DRAG_TYPE = "application/x-familyos-task";

/** Ziehbare Karte. Alle Aktionen gibt es zusätzlich als Knöpfe, z. B. für Handy und Tastatur. */
export function DraggableTask({ id, enabled, children }: { id: string; enabled: boolean; children: React.ReactNode }) {
  return (
    <div
      draggable={enabled}
      onDragStart={(event) => {
        event.dataTransfer.setData(DRAG_TYPE, id);
        event.dataTransfer.effectAllowed = "move";
      }}
      className={enabled ? "lg:cursor-grab lg:active:cursor-grabbing" : undefined}
    >
      {children}
    </div>
  );
}

export function TaskColumn({ move, children }: { move?: (occurrenceId: string) => Promise<void>; children: React.ReactNode }) {
  const [over, setOver] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <div
      onDragOver={(event) => {
        if (!move || !event.dataTransfer.types.includes(DRAG_TYPE)) return;
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false); }}
      onDrop={(event) => {
        const id = event.dataTransfer.getData(DRAG_TYPE);
        setOver(false);
        if (!move || !id) return;
        event.preventDefault();
        startTransition(() => move(id));
      }}
      className={cn("grid min-w-0 content-start gap-2 rounded-3xl bg-slate-200/60 p-3 transition lg:rounded-2xl", over && "bg-emerald-100 ring-2 ring-emerald-400", pending && "opacity-60")}
    >
      {children}
    </div>
  );
}
