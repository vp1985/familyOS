import { Suspense } from "react";
import { AppHeader } from "@/components/layout/app-header";
import { BottomNav } from "@/components/layout/bottom-nav";
import { mobilePrimaryItems, navGroupsForRole } from "@/components/layout/nav-items";
import { Notice } from "@/components/layout/notice";
import { Sidebar } from "@/components/layout/sidebar";
import { PushSync } from "@/components/notifications/push-device";
import { Button } from "@/components/ui/button";
import { logoutAction } from "@/lib/auth";
import { accountRoleLabel } from "@/lib/family-accounts";
import { requireFamilyContext } from "@/lib/family-context";
import { usesTrainings } from "@/lib/trainings";
import { unlockModules } from "@/lib/unlock-modules";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const context = await requireFamilyContext();
  const groups = navGroupsForRole(context.role, { renovation: context.family.renovationModuleEnabled, unlock: unlockModules(context.family).any, training: await usesTrainings(context.family.id) });
  const logout = <form action={logoutAction}><Button type="submit" variant="secondary" size="sm">Abmelden</Button></form>;

  return (
    <div className="min-h-screen bg-slate-100 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-0 lg:pl-60">
      <AppHeader familyName={context.family.name} userName={context.user.name} logout={logout} />
      <Sidebar groups={groups} familyName={context.family.name} userName={context.user.name} roleLabel={accountRoleLabel(context.role)} logout={logout} />
      <main className="mx-auto w-full max-w-2xl px-4 py-5 sm:px-5 lg:max-w-none lg:px-8 lg:py-6">
        <Suspense><Notice /></Suspense>
        {children}
      </main>
      <BottomNav primary={mobilePrimaryItems(context.role, groups)} groups={groups} />
      {context.role === "viewer" ? null : <PushSync />}
    </div>
  );
}
