"use client";

import { useState, useTransition } from "react";
import { connectUnlockBridgeAction } from "@/app/app/settings/actions";
import { Button } from "@/components/ui/button";

/** Zeigt die Zugangsdaten nach dem Verbinden genau einmal, fertig für die Datei des Assistenten. */
export function UnlockBridgePanel({ connected }: { connected: boolean }) {
  const [config, setConfig] = useState("");
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  const connect = () => {
    if (connected && !window.confirm("Neuen Schlüssel erstellen? Der bisherige gilt dann nicht mehr.")) return;
    startTransition(async () => {
      try {
        const { token, children } = await connectUnlockBridgeAction();
        setConfig(JSON.stringify({ url: window.location.origin, token, children: Object.fromEntries(children.map((child) => [child.name, child.id])) }, null, 2));
        setFailed(false);
      } catch {
        setFailed(true);
      }
    });
  };

  return (
    <div className="grid gap-2">
      <Button type="button" variant={connected ? "secondary" : "primary"} className="justify-self-start" disabled={pending} onClick={connect}>{connected ? "Neuen Schlüssel erstellen" : "Verbinden"}</Button>
      <div role="status" className="grid gap-2 text-sm text-slate-600">
        {failed ? "Das hat nicht geklappt. Versuche es noch einmal." : null}
        {config ? (
          <>
            <p>Speichere das auf dem Server des Assistenten als <code>familyos.json</code>. Der Schlüssel wird nur jetzt angezeigt. Die Namen müssen dort genauso heißen, Groß- und Kleinschreibung ist egal.</p>
            <pre className="overflow-x-auto rounded-xl bg-slate-900 p-3 text-xs text-slate-100 select-all">{config}</pre>
          </>
        ) : null}
      </div>
    </div>
  );
}
