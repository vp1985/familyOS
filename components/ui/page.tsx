import { cn } from "@/lib/utils";

export function PageHeader({ eyebrow, title, description, actions }: {
  eyebrow?: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        {eyebrow ? <p className="text-sm font-medium text-emerald-700">{eyebrow}</p> : null}
        <h2 className="text-2xl font-bold tracking-tight text-slate-950">{title}</h2>
        {description ? <p className="mt-1 max-w-3xl text-sm text-slate-600">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export function Panel({ id, title, badge, action, className, bodyClassName, children }: {
  /** Sprungziel: Wer über einen Link hierher kommt, sieht den Kasten hervorgehoben. */
  id?: string;
  title?: React.ReactNode;
  badge?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className={cn("min-w-0 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm lg:rounded-2xl", id && "scroll-mt-20 target:ring-2 target:ring-emerald-500", className)}>
      {title ? (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-base font-semibold text-slate-950">{title}{badge !== undefined ? <Badge>{badge}</Badge> : null}</h3>
          {action}
        </div>
      ) : null}
      <div className={cn("grid gap-2", bodyClassName)}>{children}</div>
    </section>
  );
}

const badgeTones = {
  slate: "bg-slate-100 text-slate-700",
  green: "bg-emerald-50 text-emerald-800",
  amber: "bg-amber-50 text-amber-800",
  red: "bg-rose-50 text-rose-800",
};

export function Badge({ tone = "slate", children }: { tone?: keyof typeof badgeTones; children: React.ReactNode }) {
  return <span className={cn("inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold", badgeTones[tone])}>{children}</span>;
}

/** Einheitliche Listenzeile: Text links, Betrag oder Aktion rechts. */
export function Row({ title, detail, end, className }: { title: React.ReactNode; detail?: React.ReactNode; end?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-2xl bg-slate-50 px-3 py-2.5 text-sm lg:rounded-xl", className)}>
      <div className="min-w-0 flex-1 basis-32">
        <div className="font-semibold break-words text-slate-950">{title}</div>
        {detail ? <div className="mt-0.5 text-xs break-words text-slate-500">{detail}</div> : null}
      </div>
      {end ? <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-x-2 text-right">{end}</div> : null}
    </div>
  );
}

export function Hint({ children }: { children: React.ReactNode }) {
  return <p className="rounded-2xl bg-slate-50 px-3 py-2.5 text-sm text-slate-500 lg:rounded-xl">{children}</p>;
}

export function Stat({ label, value, helper, tone }: { label: React.ReactNode; value: React.ReactNode; helper?: string; tone?: "green" | "red" }) {
  return (
    <div className="min-w-0 rounded-3xl border border-slate-200 bg-white px-4 py-3 shadow-sm lg:rounded-2xl">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={cn("mt-0.5 text-xl font-bold text-slate-950 tabular-nums", tone === "green" && "text-emerald-700", tone === "red" && "text-rose-700")}>{value}</p>
      {helper ? <p className="text-xs text-slate-500">{helper}</p> : null}
    </div>
  );
}
