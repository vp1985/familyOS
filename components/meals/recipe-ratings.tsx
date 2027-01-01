import Link from "next/link";
import { rateDishAction } from "@/app/app/meals/actions";
import { Panel } from "@/components/ui/page";
import { MemberName } from "@/components/ui/member-icon";
import { dishRatings } from "@/lib/dish-ratings";
import { cn } from "@/lib/utils";

type Member = { id: string; name: string; icon: string | null; role: string; rating: number | null; canRate: boolean };

export function RecipeRatings({ dishId, members, canManage }: { dishId: string; members: Member[]; canManage: boolean }) {
  return (
    <Panel title="Wie schmeckt es euch?" className="max-w-xl">
      {members.map((member) => {
        const given = dishRatings.find(({ value }) => value === member.rating);
        return (
          <div key={member.id} role="group" aria-label={`Bewertung von ${member.name}`} className="flex min-h-14 items-center justify-between gap-3 rounded-2xl bg-slate-50 px-3 py-1.5">
            <span className="min-w-0 font-semibold break-words"><MemberName member={member} fallback="" /></span>
            {member.canRate ? (
              <form action={rateDishAction.bind(null, dishId, member.id)} className="flex shrink-0 gap-1.5">
                {dishRatings.map(({ value, icon, label }) => {
                  const active = value === given?.value;
                  return <button key={value} type="submit" name="rating" value={active ? 0 : value} aria-pressed={active} aria-label={label} title={active ? `${label} – nochmal tippen zum Entfernen` : label} className={cn("grid size-11 cursor-pointer place-items-center rounded-xl text-xl ring-1 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:outline-none", active ? "bg-emerald-100 ring-2 ring-emerald-500" : "bg-white ring-slate-200 hover:bg-slate-100")}>{icon}</button>;
                })}
              </form>
            ) : <span className="shrink-0 text-sm text-slate-600">{given ? `${given.icon} ${given.label}` : "noch offen"}</span>}
          </div>
        );
      })}
      {canManage && !members.some(({ role }) => role === "parent") ? <p className="text-sm text-slate-600">Fehlt jemand? Lege die Person unter <Link href="/app/family" className="font-semibold text-emerald-700 hover:underline">Familie</Link> an.</p> : null}
    </Panel>
  );
}
