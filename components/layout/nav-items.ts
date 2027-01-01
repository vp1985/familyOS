import { canSeeArea, type FamilyAccessRole } from "@/lib/family-access-policy";

export type NavItem = { href: string; label: string; icon: string; requiresRenovation?: boolean; requiresUnlock?: boolean; requiresTraining?: boolean };
export type NavGroup = { title: string; items: NavItem[] };

const groups: NavGroup[] = [
  {
    title: "Alltag",
    items: [
      { href: "/app", label: "Start", icon: "🏠" },
      { href: "/app/calendar", label: "Kalender", icon: "📅" },
      { href: "/app/tasks", label: "Aufgaben", icon: "✅" },
      { href: "/app/checklists", label: "Listen", icon: "🎒" },
      { href: "/app/meals", label: "Essen", icon: "🍽️" },
      { href: "/app/shopping", label: "Einkauf", icon: "🛒" },
      { href: "/app/training", label: "Training", icon: "🏋️", requiresTraining: true },
    ],
  },
  {
    title: "Kinder",
    items: [
      { href: "/app/kids", label: "Kids", icon: "🧒" },
      { href: "/app/timetable", label: "Stundenplan", icon: "🏫" },
      { href: "/app/unlock", label: "Freischalten", icon: "🔓", requiresUnlock: true },
      { href: "/app/media", label: "Medien", icon: "📱" },
      { href: "/app/rules", label: "Regeln", icon: "📏" },
      { href: "/app/consequences", label: "Folgen", icon: "⏳" },
      { href: "/app/rewards", label: "Punkte", icon: "⭐" },
    ],
  },
  {
    title: "Geld",
    items: [
      { href: "/app/finance", label: "Kinderkonten", icon: "💶" },
      { href: "/app/work-account", label: "Arbeitskonto", icon: "⏱️" },
      { href: "/app/budget", label: "Haushalt", icon: "📊" },
      { href: "/app/projects", label: "Projekte", icon: "🧾" },
    ],
  },
  {
    title: "Organisation",
    items: [
      { href: "/app/planning", label: "Planung", icon: "🗓️" },
      { href: "/app/relationships", label: "Beziehungen", icon: "🤝" },
      { href: "/app/renovation", label: "Renovierung", icon: "🛠️", requiresRenovation: true },
      { href: "/app/tools", label: "Tools", icon: "🧰" },
      { href: "/app/family", label: "Familie", icon: "👨‍👩‍👧" },
      { href: "/app/settings", label: "Einstellungen", icon: "⚙️" },
      { href: "/app/notifications", label: "Mitteilungen", icon: "🔔" },
      { href: "/app/account", label: "Mein Konto", icon: "👤" },
    ],
  },
];

const mobilePrimary: Record<FamilyAccessRole, string[]> = {
  owner: ["/app", "/app/calendar", "/app/tasks", "/app/kids"],
  admin: ["/app", "/app/calendar", "/app/tasks", "/app/kids"],
  viewer: ["/app", "/app/calendar", "/app/tasks", "/app/checklists"],
  child: ["/app/kids", "/app/calendar", "/app/meals", "/app/rewards"],
};

export function navGroupsForRole(role: FamilyAccessRole, modules: { renovation: boolean; unlock: boolean; training: boolean }): NavGroup[] {
  return groups
    .map((group) => ({
      ...group,
      items: group.items
        .filter((item) => canSeeArea(role, item.href) && (!item.requiresRenovation || modules.renovation) && (!item.requiresUnlock || modules.unlock) && (!item.requiresTraining || modules.training))
        .map((item) => (role === "child" && item.href === "/app/kids" ? { ...item, label: "Mein Tag" } : item)),
    }))
    .filter((group) => group.items.length > 0);
}

export function mobilePrimaryItems(role: FamilyAccessRole, navGroups: NavGroup[]): NavItem[] {
  const items = navGroups.flatMap((group) => group.items);
  return mobilePrimary[role].flatMap((href) => items.find((item) => item.href === href) ?? []);
}

export function isActivePath(pathname: string, href: string) {
  return href === "/app" ? pathname === "/app" : pathname === href || pathname.startsWith(`${href}/`);
}
