import Link from "next/link";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Panel } from "@/components/ui/page";
import { loginAction } from "@/lib/auth";
import { hasBoardDevice } from "@/lib/board";
import { childLoginAction } from "@/lib/family-access";

const errorTexts: Record<string, string> = {
  invalid: "Die Anmeldedaten stimmen nicht oder der Zugang ist gesperrt.",
  "too-many": "Zu viele Versuche. Bitte warte 15 Minuten.",
  "no-family": "Dein Zugang ist keiner Familie zugeordnet oder wurde gesperrt.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const isBoard = await hasBoardDevice();

  return (
    <main className="flex min-h-screen flex-col justify-center bg-slate-100 px-5 py-8">
      <div className="mx-auto grid w-full max-w-md gap-4 lg:max-w-4xl">
        <div>
          <p className="text-sm font-medium text-emerald-700">FamilyOS</p>
          <h1 className="text-2xl font-bold text-slate-950">Einloggen</h1>
        </div>
        {isBoard ? <a href="/tafel" className="rounded-2xl bg-white px-4 py-3 text-sm font-semibold text-emerald-700 ring-1 ring-slate-200 hover:underline">Zur Familientafel</a> : null}
        {error ? <p role="alert" className="rounded-2xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900 ring-1 ring-amber-200">{errorTexts[error] ?? errorTexts.invalid}</p> : null}
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Panel title="Erwachsene" className="lg:p-6">
            <form action={loginAction} className="grid gap-4">
              <FormField label="E-Mail" name="email" type="email" autoComplete="email" required />
              <FormField label="Passwort" name="password" type="password" autoComplete="current-password" required />
              <Button type="submit">Einloggen</Button>
            </form>
          </Panel>
          <Panel title="Kinder" className="lg:p-6">
            <form action={childLoginAction} className="grid gap-4">
              <FormField label="Familienkennung" name="familyIdentifier" autoComplete="organization" hint="Steht unter „Familie“. Die E-Mail eines Elternteils geht auch." required />
              <FormField label="Kinder-Login" name="loginName" autoComplete="username" required />
              <FormField label="Kinder-Passwort" name="password" type="password" autoComplete="current-password" required />
              <Button type="submit">Als Kind einloggen</Button>
            </form>
          </Panel>
        </div>
        <details className="rounded-2xl bg-white px-4 py-3 text-sm text-slate-600 ring-1 ring-slate-200">
          <summary className="cursor-pointer font-semibold text-slate-950">Passwort vergessen?</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>Kinder und Betreuung: Eltern setzen unter „Familie“ ein neues Passwort.</li>
            <li>Weitere Eltern: Das macht, wer die Familie angelegt hat.</li>
            <li>Du hast die Familie angelegt: Ein Befehl auf dem Server erzeugt ein neues Passwort. Er steht in der Anleitung „FamilyOS auf dem NAS“.</li>
          </ul>
        </details>
        <p className="text-center text-sm text-slate-600">Noch kein Konto? <Link className="font-semibold text-slate-950 hover:underline" href="/register">Familie erstellen</Link></p>
      </div>
    </main>
  );
}
