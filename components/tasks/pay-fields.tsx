"use client";

import { useState } from "react";
import { FormField, SelectField } from "@/components/ui/form-field";

/** Zeigt immer nur das Betragsfeld des gewählten Lohnmodells. */
export function PayFields({ mode: initialMode = "NONE", fixedAmount, hourlyRate, needsApproval }: { mode?: string; fixedAmount?: string; hourlyRate?: string; needsApproval?: boolean }) {
  const [mode, setMode] = useState(initialMode);
  return (
    <>
      <SelectField label="Bezahlung" name="payMode" value={mode} onChange={(event) => setMode(event.target.value)} hint="Nur für Kinder. Geht nach Freigabe der Zeit aufs Arbeitskonto.">
        <option value="NONE">Keine</option>
        <option value="FIXED_AMOUNT">Festbetrag</option>
        <option value="HOURLY_RATE">Pro Stunde</option>
      </SelectField>
      {mode === "FIXED_AMOUNT" ? <FormField label="Festbetrag in €" name="fixedAmountEuro" inputMode="decimal" placeholder="5,00" defaultValue={fixedAmount} required /> : null}
      {mode === "HOURLY_RATE" ? <FormField label="Stundenlohn in €" name="hourlyRateEuro" inputMode="decimal" placeholder="6,00" defaultValue={hourlyRate} required /> : null}
      {mode === "NONE" ? (
        <label className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm">
          <input type="checkbox" name="unpaidTimeRequiresApproval" defaultChecked={needsApproval} className="size-4" /> Unbezahlte Zeit von Eltern freigeben lassen
        </label>
      ) : null}
    </>
  );
}
