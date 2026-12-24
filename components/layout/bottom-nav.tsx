"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { isActivePath, type NavGroup, type NavItem } from "@/components/layout/nav-items";
import { cn } from "@/lib/utils";

const tileClasses = "flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 rounded-2xl px-1 text-[0.7rem] font-medium text-slate-600 hover:bg-slate-100";

function NavTile({ item, active, onNavigate }: { item: NavItem; active: boolean; onNavigate?: () => void }) {
  return (
    <Link href={item.href} aria-current={active ? "page" : undefined} onClick={onNavigate} className={cn(tileClasses, active && "bg-emerald-50 font-semibold text-emerald-900")}>
      <span aria-hidden="true" className="text-lg">{item.icon}</span>
      <span className="max-w-full truncate">{item.label}</span>
    </Link>
  );
}

/** Handy-Leiste: vier wichtige Bereiche, alles Weitere hinter „Mehr“. */
export function BottomNav({ primary, groups }: { primary: NavItem[]; groups: NavGroup[] }) {
  const pathname = usePathname();
  const menu = useRef<HTMLDialogElement>(null);
  const close = () => menu.current?.close();

  return (
    <nav aria-label="Hauptnavigation" className="fixed inset-x-0 bottom-0 z-10 border-t border-slate-200 bg-white/95 px-2 pt-1.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur lg:hidden">
      <div className="mx-auto grid max-w-2xl grid-cols-5 gap-1">
        {primary.map((item) => <NavTile key={item.href} item={item} active={isActivePath(pathname, item.href)} />)}
        <button type="button" className={tileClasses} onClick={() => menu.current?.showModal()}>
          <span aria-hidden="true" className="text-lg">☰</span>
          Mehr
        </button>
      </div>
      <dialog
        ref={menu}
        aria-label="Alle Bereiche"
        onClick={(event) => { if (event.target === event.currentTarget) close(); }}
        className="fixed inset-x-0 top-auto bottom-0 m-0 max-h-[85dvh] w-full max-w-none overflow-y-auto rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-slate-950 backdrop:bg-slate-950/40"
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Alle Bereiche</h2>
          <button type="button" aria-label="Schließen" className="min-h-10 min-w-10 rounded-xl text-xl text-slate-500 hover:bg-slate-100" onClick={close}>×</button>
        </div>
        {groups.map((group) => (
          <div key={group.title} className="mb-3">
            <p className="pb-1 text-xs font-medium text-slate-500">{group.title}</p>
            <div className="grid grid-cols-4 gap-1">
              {group.items.map((item) => <NavTile key={item.href} item={item} active={isActivePath(pathname, item.href)} onNavigate={close} />)}
            </div>
          </div>
        ))}
      </dialog>
    </nav>
  );
}
