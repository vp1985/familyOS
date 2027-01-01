import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Drawer } from "@/components/ui/drawer";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField, SelectField } from "@/components/ui/form-field";
import { ColorPicker } from "@/components/ui/color-picker";
import { MemberName } from "@/components/ui/member-icon";
import { ProfileIconPicker } from "@/components/ui/profile-icon-picker";
import { Badge, Hint, PageHeader, Panel, Row } from "@/components/ui/page";
import { isManagerRole } from "@/lib/family-access-policy";
import { createChildAccountAction } from "@/lib/family-access";
import { accountRoleLabel, createFamilyAccountAction, getFamilyAccounts, linkParentProfileAction, resetFamilyAccountPasswordAction, setFamilyAccountEnabledAction } from "@/lib/family-accounts";
import { archiveFamilyMemberAction, createFamilyMemberAction, getFamilyMembers, updateFamilyMemberAction } from "@/lib/family-members";
import { NEW_PROFILE } from "@/lib/parent-profiles";
import { formatWallDate, todayKey } from "@/lib/local-time";
import { colorOf } from "@/lib/member-colors";

type Member = Awaited<ReturnType<typeof getFamilyMembers>>["members"][number];

function roleLabel(role: string) {
  if (role === "child") return "Kind";
  if (role === "parent") return "Elternteil";
  return "Weitere Person";
}

function ProfileFields({ member }: { member?: Member }) {
  return (
    <>
      <FormField label="Name" name="name" defaultValue={member?.name} placeholder="z. B. Mika" minLength={2} required />
      <FormField label="Geburtstag (optional)" name="birthday" type="date" max={todayKey()} defaultValue={member?.birthday?.toISOString().slice(0, 10) ?? ""} hint="Für Medienregeln nach Alter" />
      <ColorPicker name="color" value={member?.color} hint={member ? undefined : "Ohne Auswahl vergibt FamilyOS eine freie Farbe."} />
      <ProfileIconPicker name="icon" value={member?.icon} hint={member ? undefined : "Ohne Auswahl vergibt FamilyOS ein Standardsymbol."} />
    </>
  );
}

function PasswordForm({ accountId }: { accountId: string }) {
  return (
    <form action={resetFamilyAccountPasswordAction} className="grid gap-4">
      <input type="hidden" name="accountId" value={accountId} />
      <FormField label="Neues Passwort" name="newPassword" type="password" minLength={8} autoComplete="new-password" hint="Mindestens 8 Zeichen. Angemeldete Geräte werden abgemeldet." required />
      <Button type="submit">Passwort ändern</Button>
    </form>
  );
}

function EnableForm({ accountId, enabled, name }: { accountId: string; enabled: boolean; name: string }) {
  return (
    <form action={setFamilyAccountEnabledAction}>
      <input type="hidden" name="accountId" value={accountId} />
      <input type="hidden" name="enabled" value={enabled ? "false" : "true"} />
      {enabled
        ? <ConfirmButton question={`Zugang von ${name} sperren?`}>Sperren</ConfirmButton>
        : <Button type="submit" size="sm" variant="secondary">Freigeben</Button>}
    </form>
  );
}

type Profile = { id: string; name: string };

function ProfileForm({ account, freeProfiles }: { account: { id: string; name: string; profile: Profile | null }; freeProfiles: Profile[] }) {
  return (
    <form key={account.profile?.id} action={linkParentProfileAction} className="grid gap-4">
      <input type="hidden" name="accountId" value={account.id} />
      <SelectField label="Familienprofil" name="profileId" defaultValue={account.profile?.id ?? freeProfiles[0]?.id ?? NEW_PROFILE} hint="Der Zugang heißt danach wie das Profil.">
        {account.profile ? <option value={account.profile.id}>{account.profile.name}</option> : null}
        {freeProfiles.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        <option value={NEW_PROFILE}>Neues Profil „{account.name}“</option>
        {account.profile ? <option value="">Kein Profil</option> : null}
      </SelectField>
      <Button type="submit">Speichern</Button>
    </form>
  );
}

function ChildAccess({ member }: { member: Member }) {
  const account = member.userAccounts.find((entry) => entry.role === "child");
  if (account) {
    return (
      <Row
        title={`Login: ${account.childLoginName}`}
        detail={account.childAccountEnabled ? "eigener Zugang aktiv" : "Zugang gesperrt"}
        end={(
          <>
            <Drawer label="Passwort" title={`Passwort für ${member.name}`} size="sm" variant="secondary"><PasswordForm accountId={account.id} /></Drawer>
            <EnableForm accountId={account.id} enabled={account.childAccountEnabled} name={member.name} />
          </>
        )}
      />
    );
  }
  return (
    <Row
      title="Kein eigener Zugang"
      end={(
        <Drawer label="Zugang anlegen" title={`Zugang für ${member.name}`} size="sm" variant="secondary">
          <form action={createChildAccountAction} className="grid gap-4">
            <input type="hidden" name="familyMemberId" value={member.id} />
            <input type="hidden" name="enabled" value="on" />
            <FormField label="Kinder-Login" name="loginName" defaultValue={member.name.toLowerCase()} minLength={2} required />
            <FormField label="Kinder-Passwort" name="password" type="password" minLength={8} autoComplete="new-password" hint="Mindestens 8 Zeichen, nicht dein eigenes." required />
            <Button type="submit">Zugang anlegen</Button>
          </form>
        </Drawer>
      )}
    />
  );
}

export default async function FamilyPage() {
  const [{ context, members }, { accounts, freeProfiles }] = await Promise.all([getFamilyMembers(), getFamilyAccounts()]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Familie"
        description="Profile sind die Personen in der App. Einen Zugang braucht nur, wer sich selbst anmeldet."
        actions={(
          <>
            <Drawer label="Profil hinzufügen" title="Profil hinzufügen">
              <form action={createFamilyMemberAction} className="grid gap-4">
                <SelectField label="Rolle" name="role" defaultValue="child">
                  <option value="child">Kind</option>
                  <option value="parent">Elternteil</option>
                  <option value="other">Weitere Person</option>
                </SelectField>
                <ProfileFields />
                <Button type="submit">Profil speichern</Button>
              </form>
            </Drawer>
            <Drawer label="Zugang für Erwachsene" title="Zugang für Erwachsene" variant="secondary">
              <form action={createFamilyAccountAction} className="grid gap-4">
                <SelectField label="Rolle" name="accountRole" defaultValue="viewer" hint="Betreuung sieht Kalender, Aufgaben, Listen, Essen und Regeln und darf abhaken. Kein Geld, keine Beziehungen, keine Einstellungen.">
                  <option value="viewer">Betreuung (z. B. Oma, Babysitter)</option>
                  {context.role === "owner" ? <option value="admin">Elternteil (voller Zugriff)</option> : null}
                </SelectField>
                <FormField label="Name" name="accountName" minLength={2} required />
                {context.role === "owner" && freeProfiles.length > 0 ? (
                  <SelectField label="Familienprofil" name="profileId" defaultValue={NEW_PROFILE} hint="Nur bei Elternteil. Betreuung bekommt kein Profil.">
                    <option value={NEW_PROFILE}>Neues Profil mit diesem Namen</option>
                    {freeProfiles.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                  </SelectField>
                ) : null}
                <FormField label="E-Mail" name="accountEmail" type="email" autoComplete="off" required />
                <FormField label="Startpasswort" name="accountPassword" type="password" minLength={8} autoComplete="new-password" hint="Mindestens 8 Zeichen. Kann danach unter „Mein Konto“ geändert werden." required />
                <Button type="submit">Zugang anlegen</Button>
              </form>
            </Drawer>
          </>
        )}
      />

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="grid min-w-0 items-start gap-4 xl:grid-cols-2">
          {members.some((member) => member.role === "child") ? null : <EmptyState title="Noch keine Kinder" description="Lege die Kinder als Profile an. Sie bekommen dann Aufgaben, Konten und Punkte." />}
          {members.map((member) => (
            <Panel key={member.id} title={<><span aria-hidden="true" className={`size-3 rounded-full ${colorOf(member).dot}`} /><MemberName member={member} /></>} action={<Badge>{roleLabel(member.role)}</Badge>}>
              {member.birthday ? <p className="text-xs text-slate-500">Geburtstag {formatWallDate(member.birthday)}</p> : null}
              {member.role === "child" ? <ChildAccess member={member} /> : null}
              <div className="flex flex-wrap gap-2">
                <Drawer label="Bearbeiten" title={`${member.name} bearbeiten`} size="sm" variant="secondary">
                  <form action={updateFamilyMemberAction} className="grid gap-4">
                    <input type="hidden" name="memberId" value={member.id} />
                    <ProfileFields member={member} />
                    <Button type="submit">Profil speichern</Button>
                  </form>
                </Drawer>
                {member.userAccounts.every((account) => account.role === "child") ? (
                  <form action={archiveFamilyMemberAction}>
                    <input type="hidden" name="memberId" value={member.id} />
                    <ConfirmButton question={`Profil von ${member.name} archivieren? Es verschwindet aus allen Bereichen, ein eigener Zugang wird gesperrt.`}>Archivieren</ConfirmButton>
                  </form>
                ) : null}
              </div>
            </Panel>
          ))}
        </div>

        <div className="grid gap-4">
          <Panel title="Zugänge für Erwachsene">
            {accounts.map((account) => (
              <Row
                key={account.id}
                title={<>{account.name}{account.isSelf ? " (du)" : ""}</>}
                detail={<>{account.email} · {accountRoleLabel(account.role)}{account.enabled ? "" : " · gesperrt"}{isManagerRole(account.role) && !account.profile ? <span className="block font-semibold text-amber-800">Noch mit keinem Profil verbunden</span> : null}</>}
                end={account.canLink || account.canManage ? (
                  <>
                    {account.canLink ? <Drawer label={account.profile ? "Profil" : "Profil verbinden"} title={`Profil von ${account.name}`} size="sm" variant="secondary"><ProfileForm account={account} freeProfiles={freeProfiles} /></Drawer> : null}
                    {account.canManage ? (
                      <>
                        <Drawer label="Passwort" title={`Passwort für ${account.name}`} size="sm" variant="secondary"><PasswordForm accountId={account.id} /></Drawer>
                        <EnableForm accountId={account.id} enabled={account.enabled} name={account.name} />
                      </>
                    ) : null}
                  </>
                ) : null}
              />
            ))}
          </Panel>
          <Panel title="So melden sich Kinder an">
            {context.family.loginSlug
              ? <Hint>Familienkennung: <strong className="text-slate-950">{context.family.loginSlug}</strong>. Dazu den Kinder-Login und das Kinder-Passwort eingeben.</Hint>
              : <Hint>Die Familienkennung entsteht mit dem ersten Kinderzugang.</Hint>}
          </Panel>
        </div>
      </div>
    </div>
  );
}
