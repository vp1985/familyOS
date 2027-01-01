"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";

/** Merkt sich die Wahl je Gerät im angegebenen Cookie. */
export function ViewSwitch({ views, view, href, cookie, className }: { views: ReadonlyArray<{ key: string; label: string }>; view: string; href: Record<string, string>; cookie: string; className: string }) {
  return (
    <nav aria-label="Ansicht" className={cn("grid w-full gap-1 rounded-2xl bg-white p-1 ring-1 ring-slate-200 sm:w-auto lg:rounded-xl", className)}>
      {views.map(({ key, label }) => (
        <Link
          key={key}
          href={href[key]}
          prefetch={false}
          aria-current={key === view ? "page" : undefined}
          onClick={() => { document.cookie = `${cookie}=${key}; path=/app; max-age=31536000; samesite=lax`; }}
          className={cn("grid min-h-9 place-items-center rounded-xl px-1 text-xs font-semibold whitespace-nowrap transition sm:px-3 lg:min-h-8 lg:rounded-lg", key === view ? "bg-slate-950 text-white" : "text-slate-600 hover:bg-slate-100")}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
