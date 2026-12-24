"use client";

import { useEffect, useState } from "react";
import { formatCents } from "@/lib/money";

/** Reine Anzeige. Gespeichert und abgerechnet wird nur, was der Server misst. */
export function LiveTimer({ workedMs, running, hourlyRateCents, warningMinutes }: { workedMs: number; running: boolean; hourlyRateCents?: number | null; warningMinutes?: number | null }) {
  const [extraMs, setExtraMs] = useState(0);
  useEffect(() => {
    if (!running) return;
    const started = performance.now();
    const timer = window.setInterval(() => setExtraMs(performance.now() - started), 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  const total = workedMs + (running ? extraMs : 0);
  const seconds = Math.floor(total / 1000);
  const parts = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map((part) => String(part).padStart(2, "0"));
  return (
    <div className="grid gap-1 text-center">
      <p role="timer" className="text-5xl font-bold text-slate-950 tabular-nums">{parts.join(":")}</p>
      {hourlyRateCents ? <p className="text-sm font-semibold text-emerald-800">bisher etwa {formatCents(Math.round((hourlyRateCents * total) / 3_600_000))}</p> : null}
      {warningMinutes && total >= warningMinutes * 60_000 ? <p role="status" className="rounded-xl bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900">Schon über {warningMinutes} Minuten. Die Zeit läuft weiter, bis du sie stoppst.</p> : null}
    </div>
  );
}
