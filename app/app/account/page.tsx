import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { PageHeader, Panel } from "@/components/ui/page";
import { accountRoleLabel, updateOwnAccountAction } from "@/lib/family-accounts";
import { requireFamilyRole } from "@/lib/family-context";

export default async function AccountPage() {
  const context = await requireFamilyRole(["owner", "admin", "viewer"]);
  return (
    <div className="space-y-5">
      <PageHeader title="Mein Konto" description={`${context.user.email} · ${accountRoleLabel(context.role)}`} />
      <Panel className="max-w-xl">
        <form action={updateOwnAccountAction} className="grid gap-4">
          <FormField label="Name" name="name" defaultValue={context.user.name} minLength={2} required />
          <FormField label="Neues Passwort" name="newPassword" type="password" minLength={8} autoComplete="new-password" hint="Leer lassen, um es zu behalten. Eine Änderung meldet andere Geräte ab." />
          <FormField label="Aktuelles Passwort" name="currentPassword" type="password" autoComplete="current-password" hint="Nur nötig, wenn du ein neues Passwort setzt." />
          <Button type="submit" className="justify-self-start">Speichern</Button>
        </form>
      </Panel>
    </div>
  );
}
