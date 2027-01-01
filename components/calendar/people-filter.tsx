"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { cn } from "@/lib/utils";

function remember(cookie: string, keys: string[]) {
  document.cookie = `${cookie}=${keys.join(".")}; path=/app; max-age=${keys.length > 0 ? 31536000 : 0}; samesite=lax`;
}

/** Farblegende und Schalter in einem: Ein Tipp auf den Namen blendet die Termine aus. Gemerkt wird es je Gerät im Cookie. */
export function PeopleFilter({ people, hidden: initial, cookie, children }: { people: Array<{ key: string; name: string; dot: string }>; hidden: string[]; cookie: string; children?: React.ReactNode }) {
  const router = useRouter();
  const [hidden, setHidden] = useState(initial);
  const [pending, startTransition] = useTransition();
  const save = (next: string[]) => {
    setHidden(next);
    remember(cookie, next);
    startTransition(() => router.refresh());
  };

  return (
    <div role="group" aria-label="Termine anzeigen von" aria-busy={pending} className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-slate-700">
      {people.map(({ key, name, dot }) => {
        const off = hidden.includes(key);
        return (
          <button key={key} type="button" aria-pressed={!off} title={off ? `${name} einblenden` : `${name} ausblenden`} onClick={() => save(off ? hidden.filter((other) => other !== key) : [...hidden, key])} className={cn("flex min-h-9 items-center gap-1.5 rounded-full border px-3 transition lg:min-h-8", off ? "border-dashed border-slate-400 text-slate-600 line-through hover:bg-white" : "border-slate-200 bg-white hover:bg-slate-50")}>
            <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-full", dot, off && "opacity-30")} />{name}
          </button>
        );
      })}
      {hidden.length > 0 ? <button type="button" onClick={() => save([])} className="min-h-9 px-2 font-semibold text-emerald-700 hover:underline lg:min-h-8">Alle zeigen</button> : null}
      {children}
    </div>
  );
}
