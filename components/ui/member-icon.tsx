import { PersonAvatar } from "@/components/ui/person-avatar";
import { iconText, parseAvatar } from "@/lib/avatars";
import { cn } from "@/lib/utils";

/** Symbol einer Person, so groß wie die Schrift daneben. Wo nur Text geht, etwa in Auswahllisten, gilt `iconText`. */
export function MemberIcon({ icon, fallback = "👤", className }: { icon?: string | null; fallback?: string; className?: string }) {
  const avatar = parseAvatar(icon);
  return avatar ? <PersonAvatar avatar={avatar} className={cn("inline-block h-[1.5em] w-[1.3em] shrink-0 align-[-0.4em]", className)} /> : <>{iconText(icon) ?? fallback}</>;
}

/** Symbol und Name in einem Stück, auch innerhalb von Flex-Zeilen. */
export function MemberName({ member, fallback }: { member: { name: string; icon?: string | null }; fallback?: string }) {
  return <span><MemberIcon icon={member.icon} fallback={fallback} /> {member.name}</span>;
}
