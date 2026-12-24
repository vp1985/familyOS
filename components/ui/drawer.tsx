"use client";

import { useId, useRef } from "react";
import { buttonClasses } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Formular auf Klick: am PC als Seitenfenster rechts, am Handy von unten. Schließt beim Absenden. */
export function Drawer({ label, title, variant, size, className, disabled, ariaLabel, children }: {
  label: React.ReactNode;
  title: string;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "md" | "sm";
  className?: string;
  disabled?: boolean;
  /** Nötig, wenn label nur ein Symbol ist. */
  ariaLabel?: string;
  children: React.ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  return (
    <>
      <button type="button" aria-label={ariaLabel} disabled={disabled} className={cn(buttonClasses({ variant, size }), className)} onClick={() => dialog.current?.showModal()}>
        {label}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
        onSubmit={() => dialog.current?.close()}
        className="fixed inset-x-0 top-auto bottom-0 m-0 max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-3xl bg-white p-0 text-left text-slate-950 shadow-2xl backdrop:bg-slate-950/40 lg:inset-y-0 lg:right-0 lg:left-auto lg:h-dvh lg:max-h-none lg:w-[30rem] lg:rounded-none lg:rounded-l-3xl"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-slate-100 bg-white px-5 py-4">
          <h2 id={titleId} className="text-lg font-semibold">{title}</h2>
          <button type="button" aria-label="Schließen" className="min-h-10 min-w-10 rounded-xl text-xl text-slate-500 hover:bg-slate-100" onClick={() => dialog.current?.close()}>×</button>
        </div>
        <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">{children}</div>
      </dialog>
    </>
  );
}
