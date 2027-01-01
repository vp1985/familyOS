"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MemberName } from "@/components/ui/member-icon";
import type { BoardCheck, BoardData } from "@/lib/board";
import { cn } from "@/lib/utils";

const REFRESH_MS = 30_000;
const UNDO_MS = 5_000;
const timeFormat = new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" });
const dateFormat = new Intl.DateTimeFormat("de-DE", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Berlin" });

const keyOf = (check: BoardCheck) => `${check.kind}:${check.id}`;

/** Hält den Stand aktuell. Anfragen laufen nacheinander, damit keine ältere Antwort eine neuere überschreibt. */
function useBoard(initial: BoardData) {
  const [data, setData] = useState(initial);
  const [now, setNow] = useState(initial.now);
  const [offline, setOffline] = useState(false);
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const timers = useRef(new Map<string, number>());

  const load = useCallback((check?: BoardCheck) => {
    const run = queue.current.then(async () => {
      try {
        const response = await fetch("/tafel/daten", {
          cache: "no-store",
          signal: AbortSignal.timeout(15_000),
          ...(check ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(check) } : {}),
        });
        if (response.status === 401) return window.location.reload();
        if (!response.ok) throw new Error(String(response.status));
        const next = await response.json() as BoardData;
        // Neuer Server heißt meist neue Version. Erst neu laden, wenn niemand mehr „Rückgängig“ drücken kann.
        if (next.serverId !== initial.serverId && timers.current.size === 0) return window.location.reload();
        setData(next);
        setOffline(false);
      } catch {
        setOffline(true);
      }
    });
    queue.current = run;
    return run;
  }, [initial.serverId]);

  const drop = useCallback((key: string) => setPending((current) => new Set([...current].filter((entry) => entry !== key))), []);

  const toggle = useCallback((check: BoardCheck) => {
    const key = keyOf(check);
    const running = timers.current.get(key);
    if (running !== undefined) {
      window.clearTimeout(running);
      timers.current.delete(key);
      drop(key);
      return;
    }
    setPending((current) => new Set(current).add(key));
    timers.current.set(key, window.setTimeout(() => {
      timers.current.delete(key);
      void load(check).then(() => drop(key));
    }, UNDO_MS));
  }, [drop, load]);

  useEffect(() => {
    const running = timers.current;
    const wake = () => { if (document.visibilityState === "visible") { setNow(Date.now()); void load(); } };
    const clock = window.setInterval(() => setNow(Date.now()), 1_000);
    const refresh = window.setInterval(wake, REFRESH_MS);
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    return () => {
      window.clearInterval(clock);
      window.clearInterval(refresh);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
      for (const timer of running.values()) window.clearTimeout(timer);
      running.clear();
    };
  }, [load]);

  return { data, now, offline, pending, toggle };
}

/** Verhindert, dass der Bildschirm ausgeht. Nach einem Wechsel der Ansicht muss man das neu anfordern. */
function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let stopped = false;
    const request = async () => {
      if (document.visibilityState !== "visible") return;
      const next = await navigator.wakeLock?.request("screen").catch(() => null) ?? null;
      if (stopped) void next?.release();
      else lock = next;
    };
    void request();
    document.addEventListener("visibilitychange", request);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", request);
      void lock?.release();
    };
  }, []);
}

function CheckButton({ title, detail, late, pending, onToggle }: { title: string; detail?: string | null; late?: boolean; pending: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={pending}
      onClick={onToggle}
      className={cn("flex min-h-12 w-full touch-manipulation items-center gap-3 rounded-xl px-3 py-2 text-left ring-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500", pending ? "bg-emerald-50 ring-emerald-200" : "bg-white ring-slate-200 active:bg-slate-100")}
    >
      <span aria-hidden="true" className={cn("grid size-7 shrink-0 place-items-center rounded-full border-2 text-sm font-bold", pending ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-300")}>{pending ? "✓" : ""}</span>
      <span className="min-w-0 flex-1">
        <span className={cn("block font-semibold break-words", pending ? "text-slate-500 line-through" : "text-slate-950")}>{title}</span>
        {pending ? <span className="block text-sm font-semibold text-emerald-800">Rückgängig</span> : detail ? <span className={cn("block text-sm", late ? "font-semibold text-rose-700" : "text-slate-600")}>{detail}</span> : null}
      </span>
    </button>
  );
}

function Entry({ title, detail }: { title: string; detail: string }) {
  return (
    <li className="flex gap-3 rounded-xl bg-sky-50 px-3 py-2">
      <span className="min-w-0 flex-1">
        <span className="block font-semibold break-words text-slate-950">{title}</span>
        <span className="block text-sm text-sky-900">{detail}</span>
      </span>
    </li>
  );
}

function Section({ title, count, children }: { title: React.ReactNode; count?: number; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <h2 className="mb-3 flex items-baseline justify-between gap-2 text-lg font-bold text-slate-950">{title}{count ? <span className="text-base font-semibold text-slate-600">{count}</span> : null}</h2>
      {children}
    </section>
  );
}

const Quiet = ({ children }: { children: React.ReactNode }) => <p className="text-slate-600">{children}</p>;

export function FamilyBoard({ initial, isDevice }: { initial: BoardData; isDevice: boolean }) {
  const { data, now, offline, pending, toggle } = useBoard(initial);
  useWakeLock();
  const check = (kind: BoardCheck["kind"], id: string) => ({ pending: pending.has(keyOf({ kind, id })), onToggle: () => toggle({ kind, id }) });
  const { shared, tomorrow, shopping } = data;

  return (
    <main className="flex min-h-dvh flex-col gap-4 bg-slate-100 p-4">
      {/* Alle Maße hängen an rem, so wächst die Tafel auf dem Fernseher mit. */}
      <style>{"html{font-size:clamp(16px,1.05vw,40px)}"}</style>
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-1">
        <div>
          <h1 className="text-sm font-semibold text-emerald-800">{data.familyName}</h1>
          <p className="text-2xl font-bold text-slate-950">{dateFormat.format(now)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          {offline ? <p role="status" className="rounded-xl bg-amber-100 px-3 py-2 font-semibold text-amber-950">Keine Verbindung, Stand {timeFormat.format(data.now)} Uhr</p> : null}
          {/* Voller Seitenwechsel, damit die Schriftgröße der Tafel nicht mitkommt. */}
          <button type="button" onClick={() => window.location.assign(isDevice ? "/login" : "/app")} className="min-h-11 rounded-xl px-3 text-sm font-semibold text-slate-600 hover:bg-slate-200">{isDevice ? "Anmelden" : "Zurück zu FamilyOS"}</button>
          <time className="text-4xl font-bold text-slate-950 tabular-nums">{timeFormat.format(now)}</time>
        </div>
      </header>

      <div className="grid flex-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(15rem,20rem)]">
        <div className="grid items-start gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(100%,12rem),1fr))]">
          {data.members.length === 0 ? <Section title="Noch keine Profile"><Quiet>Eltern legen sie unter „Familie“ an.</Quiet></Section> : null}
          {data.members.map((member) => (
            <Section key={member.id} title={<MemberName member={member} fallback="🙂" />} count={member.tasks.length}>
              <div className="grid gap-2">
                {member.events.length ? <ul className="grid gap-2">{member.events.map((event) => <Entry key={event.id} title={event.title} detail={event.time} />)}</ul> : null}
                {member.tasks.map((task) => <CheckButton key={task.id} title={task.title} detail={task.due} late={task.overdue} {...check("task", task.id)} />)}
                {member.finished ? <p className="font-semibold text-emerald-800">✓ {member.finished} heute erledigt</p> : null}
                {!member.tasks.length && !member.events.length && !member.finished ? <Quiet>Heute nichts offen</Quiet> : null}
              </div>
            </Section>
          ))}
        </div>

        <aside className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-1">
          {shared.events.length ? <Section title="Für alle"><ul className="grid gap-2">{shared.events.map((event) => <Entry key={event.id} title={event.title} detail={event.time} />)}</ul></Section> : null}
          <Section title="Heute gibt es">
            {shared.meals.length ? <ul className="grid gap-2">{shared.meals.map((meal) => <li key={meal.id}><span className="block font-semibold break-words text-slate-950">{meal.title}</span><span className="text-sm text-slate-600">{meal.detail}</span></li>)}</ul> : <Quiet>Noch nichts geplant</Quiet>}
          </Section>
          <Section title="Einkaufsliste" count={shopping.count}>
            <div className="grid gap-2">
              {shopping.items.map((item) => <CheckButton key={item.id} title={item.name} detail={item.quantity} {...check("shopping", item.id)} />)}
              {shopping.count > shopping.items.length ? <Quiet>und {shopping.count - shopping.items.length} weitere</Quiet> : null}
              {shopping.count === 0 ? <Quiet>Alles eingekauft</Quiet> : null}
            </div>
          </Section>
          <Section title={`Morgen, ${tomorrow.label}`}>
            {tomorrow.events.length || tomorrow.meals.length ? (
              <ul className="grid gap-2">
                {tomorrow.events.map((event) => <Entry key={event.id} title={event.title} detail={[event.time, event.person].filter(Boolean).join(" · ")} />)}
                {tomorrow.meals.map((meal) => <li key={meal.id} className="text-slate-700">🍽️ {meal.title}</li>)}
              </ul>
            ) : <Quiet>Keine Termine</Quiet>}
          </Section>
        </aside>
      </div>
    </main>
  );
}
