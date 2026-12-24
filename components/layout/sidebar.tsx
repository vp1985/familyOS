"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isActivePath, type NavGroup } from "@/components/layout/nav-items";
import { cn } from "@/lib/utils";

export function Sidebar({ groups, familyName, userName, roleLabel, logout }: {
  groups: NavGroup[];
  familyName: string;
  userName: string;
  roleLabel: string;
  logout: React.ReactNode;
}) {
  const pathname = usePathname();
  return (
    <aside className="fixed inset-y-0 left-0 z-20 hidden w-60 flex-col border-r border-slate-200 bg-white lg:flex">
      <div className="px-5 pt-5 pb-3">
        <p className="text-xs font-semibold text-emerald-700">FamilyOS</p>
        <p className="truncate text-lg font-bold text-slate-950">{familyName}</p>
      </div>
      <nav aria-label="Hauptnavigation" className="flex-1 space-y-4 overflow-y-auto px-3 py-2">
        {groups.map((group) => (
          <div key={group.title}>
            <p className="px-2 pb-1 text-xs font-medium text-slate-500">{group.title}</p>
            {group.items.map((item) => {
              const active = isActivePath(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-3 rounded-xl px-2 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100",
                    active && "bg-emerald-50 font-semibold text-emerald-900 hover:bg-emerald-50",
                  )}
                >
                  <span aria-hidden="true" className="w-6 text-center">{item.icon}</span>
                  {item.label}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="flex items-center justify-between gap-2 border-t border-slate-200 px-5 py-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-950">{userName}</p>
          <p className="truncate text-xs text-slate-500">{roleLabel}</p>
        </div>
        {logout}
      </div>
    </aside>
  );
}
