import { cookies } from "next/headers";
import Link from "next/link";
import { createMealPlanEntryAction, deleteMealPlanEntryAction, rememberMealAction, updateMealPlanEntryAction } from "@/app/app/meals/actions";
import { addMealIngredientsAction } from "@/app/app/shopping/actions";
import { ViewSwitch } from "@/components/calendar/view-switch";
import { DishPicker } from "@/components/meals/dish-picker";
import { MealWeeks } from "@/components/meals/meal-weeks";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Drawer } from "@/components/ui/drawer";
import { FormField, MemberSelect, SelectField, TextareaField } from "@/components/ui/form-field";
import { PageHeader } from "@/components/ui/page";
import { PeriodNav, WeekGrid } from "@/components/ui/week-nav";
import { eventTimeLabel } from "@/lib/calendar";
import { calendarViews, formatViewTitle, shiftView } from "@/lib/calendar-view";
import { DEFAULT_SERVINGS, dishKey } from "@/lib/dish-input";
import { todayKey } from "@/lib/local-time";
import { getMealPlannerPageData, mealKindLabel, parseMealView } from "@/lib/meal-planner";
import { colorOf } from "@/lib/member-colors";

const mealViewCookie = "familyos_meals_view";
const mealViews = calendarViews.filter(({ key }) => parseMealView(key)).reverse();
const dateKey = (date: Date) => date.toISOString().slice(0, 10);

type MealsData = Awaited<ReturnType<typeof getMealPlannerPageData>>;

function MealFields({ members, dishes, date, plan }: { members: MealsData["members"]; dishes: MealsData["dishes"]; date: string; plan?: MealsData["days"][number]["plans"][number] }) {
  return (
    <>
      <DishPicker dishes={dishes} servings={plan?.servings ?? (members.length || DEFAULT_SERVINGS)} ingredients={plan?.ingredients ?? null} />
      <FormField label="Gericht" name="dishName" placeholder="z. B. Nudeln mit Tomatensauce" defaultValue={plan?.dishName} minLength={2} required />
      <div className="grid grid-cols-2 gap-3">
        <FormField label="Datum" name="plannedDate" type="date" defaultValue={date} required />
        <SelectField label="Mahlzeit" name="mealKind" defaultValue={plan?.mealKind ?? "DINNER"}>
          <option value="BREAKFAST">Frühstück</option>
          <option value="LUNCH">Mittag</option>
          <option value="DINNER">Abendessen</option>
          <option value="UNSPECIFIED">Sonstiges</option>
        </SelectField>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <MemberSelect label="Wer kocht?" name="cookMemberId" members={members} emptyLabel="Noch offen" defaultValue={plan?.cookMemberId ?? ""} />
        <MemberSelect label="Für wen?" members={members} emptyLabel="Ganze Familie" defaultValue={plan?.familyMemberId ?? ""} />
      </div>
      <TextareaField label="Notiz (optional)" name="note" placeholder="z. B. Reste verwerten, Rezept-Link" defaultValue={plan?.note ?? undefined} />
      <TextareaField label="Zutaten (optional)" name="ingredients" hint="Eine pro Zeile. Du kannst sie danach auf die Einkaufsliste setzen." placeholder={"500 g Nudeln\n1 Dose Tomaten"} maxLength={2000} defaultValue={plan?.ingredients ?? undefined} />
      <label className="flex items-start gap-3 rounded-xl bg-slate-50 px-3 py-2 text-sm">
        <input type="checkbox" name="visibleInNutrition" defaultChecked={plan?.visibleInNutrition ?? true} className="mt-0.5 size-4" />
        Als Gerichte-Vorschlag für VeraVital vormerken
      </label>
      <Button type="submit">Gericht speichern</Button>
    </>
  );
}

export default async function MealsPage({ searchParams }: { searchParams: Promise<{ view?: string; week?: string }> }) {
  const params = await searchParams;
  const view = parseMealView(params.view) ?? parseMealView((await cookies()).get(mealViewCookie)?.value) ?? "week";
  const { context, members, dishes, date, days } = await getMealPlannerPageData(view, params.week);
  const today = todayKey();
  const defaultDate = days.some((day) => day.key === today) ? today : days[0].key;
  const recipeIds = new Map(dishes.map((dish) => [dish.nameKey, dish.id]));
  const href = (target: string, targetView: string = view) => `/app/meals?view=${targetView}&week=${target}`;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Essensplan"
        actions={
          <>
            {context.canManage ? <Drawer label="Gericht eintragen" title="Gericht eintragen">
              <form action={createMealPlanEntryAction} className="grid gap-4"><MealFields members={members} dishes={dishes} date={defaultDate} /></form>
            </Drawer> : null}
            <Button asChild variant="secondary"><Link href="/app/meals/recipes">Rezepte</Link></Button>
          </>
        }
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PeriodNav previous={href(dateKey(shiftView(view, date, -1)))} today={href(today)} next={href(dateKey(shiftView(view, date, 1)))} title={formatViewTitle(view, date)} />
        <ViewSwitch views={mealViews} view={view} href={Object.fromEntries(mealViews.map(({ key }) => [key, href(defaultDate, key)]))} cookie={mealViewCookie} className="grid-cols-2" />
      </div>
      {view === "fourweeks" ? <MealWeeks days={days} todayKey={today} /> : <WeekGrid
        days={days}
        todayKey={today}
        renderDay={(index) => <>
          {days[index].events.length > 0 ? (
            <ul aria-label="Termine" className="grid gap-1">
              {days[index].events.map((event) => (
                <li key={event.id}>
                  <Link href={`/app/calendar?view=day&date=${days[index].key}&event=${event.id}`} prefetch={false} className={`block rounded-md px-1.5 py-0.5 text-xs break-words ${colorOf(event.member).chip}`}>
                    <span className="font-semibold">{eventTimeLabel(event, days[index].date)} {event.member?.name ?? "Familie"}</span> {event.title}
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
          {days[index].plans.length === 0 ? <p className="px-1 text-xs text-slate-500">nichts geplant</p> : days[index].plans.map((plan) => (
          <article key={plan.id} className="min-w-0 rounded-xl bg-white px-2.5 py-2 text-sm ring-1 ring-slate-200">
            <p className="text-xs font-semibold text-orange-700">{mealKindLabel(plan.mealKind)}</p>
            <p className="font-semibold break-words text-slate-950">{plan.dishName}</p>
            {plan.member ? <p className="text-xs text-slate-500">für {plan.member.name}</p> : null}
            {plan.cook ? <p className="text-xs font-semibold text-slate-700">{plan.cook.name} kocht</p> : null}
            {plan.conflicts.map((event) => <p key={event.id} className="mt-1 rounded-md bg-amber-100 px-1.5 py-1 text-xs break-words text-amber-950">⚠ {plan.cook?.name}: {eventTimeLabel(event, days[index].date)} „{event.title}“</p>)}
            {recipeIds.has(dishKey(plan.dishName)) ? <Link href={`/app/meals/recipes/${recipeIds.get(dishKey(plan.dishName))}${plan.servings ? `?portionen=${plan.servings}` : ""}`} prefetch={false} className="mt-1 inline-block py-1 text-xs font-semibold text-emerald-700 hover:underline">Rezept öffnen</Link> : null}
            {plan.note ? <p className="mt-1 text-xs break-words text-slate-600">{plan.note}</p> : null}
            {plan.ingredients ? (
              <form action={addMealIngredientsAction.bind(null, plan.id)}>
                <Button type="submit" size="sm" variant="secondary" className="mt-2 h-auto text-left">{plan.ingredientsListedAt ? "Zutaten erneut auf die Liste" : "Zutaten auf die Liste"}</Button>
                {plan.ingredientsListedAt ? <p className="mt-1 text-xs text-emerald-700">✓ übernommen</p> : null}
              </form>
            ) : null}
            {context.canManage ? (
              <div className="-ml-2 flex flex-wrap">
                <Drawer label="Ändern" title="Gericht ändern" size="sm" variant="ghost" className="min-h-7 px-2">
                  <form action={updateMealPlanEntryAction.bind(null, plan.id)} className="grid gap-4"><MealFields members={members} dishes={dishes} date={days[index].key} plan={plan} /></form>
                </Drawer>
                {recipeIds.has(dishKey(plan.dishName)) ? null : <form action={rememberMealAction.bind(null, plan.id)}><Button type="submit" size="sm" variant="ghost" className="min-h-7 px-2" aria-label={`${plan.dishName} als Rezept merken`}>Merken</Button></form>}
                <form action={deleteMealPlanEntryAction.bind(null, plan.id)}><ConfirmButton question={`„${plan.dishName}“ entfernen?`} className="min-h-7 px-2">Entfernen</ConfirmButton></form>
              </div>
            ) : null}
          </article>
          ))}
        </>}
      />}
    </div>
  );
}
