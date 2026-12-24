import { createMealPlanEntryAction, deleteMealPlanEntryAction } from "@/app/app/meals/actions";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Drawer } from "@/components/ui/drawer";
import { FormField, MemberSelect, SelectField, TextareaField } from "@/components/ui/form-field";
import { PageHeader } from "@/components/ui/page";
import { WeekGrid, WeekNav } from "@/components/ui/week-nav";
import { todayKey } from "@/lib/local-time";
import { getMealPlannerPageData, mealKindLabel } from "@/lib/meal-planner";

export default async function MealsPage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const { context, members, week, days } = await getMealPlannerPageData((await searchParams).week);
  const today = todayKey();
  const defaultDate = days.some((day) => day.key === today) ? today : days[0].key;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Essensplan"
        actions={context.canManage ? (
          <Drawer label="Gericht eintragen" title="Gericht eintragen">
            <form action={createMealPlanEntryAction} className="grid gap-4">
              <FormField label="Gericht" name="dishName" placeholder="z. B. Nudeln mit Tomatensauce" minLength={2} required />
              <div className="grid grid-cols-2 gap-3">
                <FormField label="Datum" name="plannedDate" type="date" defaultValue={defaultDate} required />
                <SelectField label="Mahlzeit" name="mealKind" defaultValue="DINNER">
                  <option value="BREAKFAST">Frühstück</option>
                  <option value="LUNCH">Mittag</option>
                  <option value="DINNER">Abendessen</option>
                  <option value="UNSPECIFIED">Sonstiges</option>
                </SelectField>
              </div>
              <MemberSelect members={members} emptyLabel="Ganze Familie" />
              <TextareaField label="Notiz (optional)" name="note" placeholder="z. B. Reste verwerten, Rezept-Link, Einkaufshinweis" />
              <label className="flex items-start gap-3 rounded-xl bg-slate-50 px-3 py-2 text-sm">
                <input type="checkbox" name="visibleInNutrition" defaultChecked className="mt-0.5 size-4" />
                Als Gerichte-Vorschlag für VeraVital vormerken
              </label>
              <Button type="submit">Gericht speichern</Button>
            </form>
          </Drawer>
        ) : null}
      />
      <WeekNav path="/app/meals" week={week} />
      <WeekGrid
        days={days}
        todayKey={today}
        renderDay={(index) => days[index].plans.length === 0 ? <p className="px-1 text-xs text-slate-400">nichts geplant</p> : days[index].plans.map((plan) => (
          <article key={plan.id} className="min-w-0 rounded-xl bg-slate-50 px-2.5 py-2 text-sm">
            <p className="text-xs font-semibold text-orange-700">{mealKindLabel(plan.mealKind)}</p>
            <p className="font-semibold break-words text-slate-950">{plan.dishName}</p>
            {plan.member ? <p className="text-xs text-slate-500">für {plan.member.name}</p> : null}
            {plan.note ? <p className="mt-1 text-xs break-words text-slate-600">{plan.note}</p> : null}
            {context.canManage ? <form action={deleteMealPlanEntryAction.bind(null, plan.id)}><ConfirmButton question={`„${plan.dishName}“ entfernen?`} className="-ml-2 min-h-7 px-2">Entfernen</ConfirmButton></form> : null}
          </article>
        ))}
      />
    </div>
  );
}
