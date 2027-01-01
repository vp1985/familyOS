"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

/** Hält den Bildschirm beim Kochen an, soweit Gerät und Browser das können. */
function useWakeLock() {
  useEffect(() => {
    if (!("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let left = false;
    const request = async () => {
      if (document.visibilityState !== "visible") return;
      const next = await navigator.wakeLock.request("screen").catch(() => null);
      if (left) await next?.release();
      else lock = next;
    };
    void request();
    // Der Browser gibt die Sperre frei, sobald die Seite in den Hintergrund geht.
    document.addEventListener("visibilitychange", request);
    return () => {
      left = true;
      document.removeEventListener("visibilitychange", request);
      void lock?.release();
    };
  }, []);
}

function CheckList({ items, numbered }: { items: string[]; numbered?: boolean }) {
  const [done, setDone] = useState<ReadonlySet<number>>(new Set());
  const toggle = (index: number) => setDone((current) => {
    const next = new Set(current);
    if (!next.delete(index)) next.add(index);
    return next;
  });
  return (
    <ul className="grid gap-2">
      {items.map((item, index) => (
        <li key={index}>
          <label className={cn("flex cursor-pointer items-start gap-3 rounded-2xl bg-slate-50 p-3 text-base leading-relaxed has-focus-visible:ring-2 has-focus-visible:ring-emerald-500 lg:text-lg", done.has(index) && "text-slate-500 line-through")}>
            <input type="checkbox" checked={done.has(index)} onChange={() => toggle(index)} className="mt-1 size-5 shrink-0 accent-emerald-600" />
            <span className="min-w-0 break-words">{numbered ? <strong className="mr-2 text-emerald-700">{index + 1}.</strong> : null}{item}</span>
          </label>
        </li>
      ))}
    </ul>
  );
}

export function RecipeCooker({ ingredients, steps, children }: { ingredients: string[]; steps: string[]; children?: React.ReactNode }) {
  useWakeLock();
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
      <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="mb-3 text-lg font-semibold">Zutaten</h3>
        {ingredients.length > 0 ? <CheckList items={ingredients} /> : <p className="text-sm text-slate-600">Keine Zutaten hinterlegt.</p>}
      </section>
      <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="mb-3 text-lg font-semibold">Zubereitung</h3>
        {children}
        {steps.length > 0 ? <CheckList items={steps} numbered /> : <p className="text-sm text-slate-600">Noch keine Schritte hinterlegt.</p>}
      </section>
    </div>
  );
}
