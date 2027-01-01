import * as React from "react";
import { iconText } from "@/lib/avatars";
import { cn } from "@/lib/utils";

const controlClasses =
  "min-h-11 w-full min-w-0 rounded-2xl border border-slate-200 bg-white px-4 text-base text-slate-950 shadow-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 lg:min-h-10 lg:rounded-xl lg:px-3 lg:text-sm";

type FieldProps = { label: string; hint?: string };

/** Die id ist je Feld eindeutig, damit mehrere Formulare mit gleichen Feldnamen auf eine Seite passen. */
function Field({ id, label, hint, children }: FieldProps & { id: string; children: React.ReactNode }) {
  return (
    <label className="grid min-w-0 content-start gap-1.5 text-sm font-medium text-slate-800" htmlFor={id}>
      {label}
      {children}
      {hint ? <span className="text-xs font-normal text-slate-500">{hint}</span> : null}
    </label>
  );
}

export function FormField({ label, hint, className, id, ...props }: React.InputHTMLAttributes<HTMLInputElement> & FieldProps) {
  const generatedId = React.useId();
  const fieldId = id ?? generatedId;
  return (
    <Field id={fieldId} label={label} hint={hint}>
      <input id={fieldId} className={cn(controlClasses, className)} {...props} />
    </Field>
  );
}

export function SelectField({ label, hint, className, id, children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement> & FieldProps) {
  const generatedId = React.useId();
  const fieldId = id ?? generatedId;
  return (
    <Field id={fieldId} label={label} hint={hint}>
      <select id={fieldId} className={cn(controlClasses, className)} {...props}>{children}</select>
    </Field>
  );
}

export function TextareaField({ label, hint, className, id, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & FieldProps) {
  const generatedId = React.useId();
  const fieldId = id ?? generatedId;
  return (
    <Field id={fieldId} label={label} hint={hint}>
      <textarea id={fieldId} rows={3} className={cn(controlClasses, "py-2.5", className)} {...props} />
    </Field>
  );
}

export function MemberSelect({ members, label = "Person", name = "familyMemberId", emptyLabel, ...props }: {
  members: Array<{ id: string; name: string; icon?: string | null }>;
  label?: string;
  /** Text der leeren Auswahl; ohne Angabe muss eine Person gewählt werden. */
  emptyLabel?: string;
} & Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "children">) {
  return (
    <SelectField label={label} name={name} defaultValue="" required={!emptyLabel} {...props}>
      <option value="" disabled={!emptyLabel}>{emptyLabel ?? "Bitte wählen"}</option>
      {members.map((member) => <option key={member.id} value={member.id}>{iconText(member.icon) ? `${iconText(member.icon)} ` : ""}{member.name}</option>)}
    </SelectField>
  );
}
