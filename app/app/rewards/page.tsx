import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Drawer } from "@/components/ui/drawer";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField, MemberSelect, SelectField } from "@/components/ui/form-field";
import { IconPicker } from "@/components/ui/icon-picker";
import { Badge, Hint, PageHeader, Panel, Row } from "@/components/ui/page";
import { MemberName } from "@/components/ui/member-icon";
import { getGamificationPageData } from "@/lib/gamification";
import { assignBadgeAction, createPointTransactionAction, createRewardAction, deactivateRewardAction, deleteBadgeAction, redeemRewardAction, updateRewardAction } from "./actions";

function RewardFields({ reward }: { reward?: Awaited<ReturnType<typeof getGamificationPageData>>["rewards"][number] }) {
  return (
    <>
      <FormField label="Belohnung" name="title" placeholder="z. B. Filmabend" defaultValue={reward?.title} minLength={2} required />
      <FormField label="Kosten in Punkten" name="costPoints" type="number" min="1" placeholder="30" defaultValue={reward?.costPoints} required />
      <FormField label="Beschreibung (optional)" name="description" defaultValue={reward?.description ?? undefined} />
      <Button type="submit">Belohnung speichern</Button>
    </>
  );
}

export default async function RewardsPage() {
  const { context, members, balances, pointTransactions, rewards, redemptions } = await getGamificationPageData();
  const { canManage } = context;
  const ownPoints = balances.find((entry) => entry.member.id === context.childMemberId)?.points ?? 0;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Punkte und Belohnungen"
        description={canManage ? "Punkte (Drachmen) werden gegen Belohnungen getauscht. XP zeigen nur den Fortschritt." : "Für eine Belohnung sprichst du mit deinen Eltern, sie lösen sie ein."}
        actions={canManage && members.length > 0 ? (
          <>
            <Drawer label="Punkte vergeben" title="Punkte vergeben oder abziehen">
              <form action={createPointTransactionAction} className="grid gap-4">
                <MemberSelect members={members} label="Kind" />
                <FormField label="Punkte" name="points" type="number" placeholder="10 oder -5" required />
                <FormField label="Grund" name="reason" placeholder="z. B. beim Kochen geholfen" minLength={2} required />
                <Button type="submit">Speichern</Button>
              </form>
            </Drawer>
            <Drawer label="Badge vergeben" title="Badge vergeben" variant="secondary">
              <form action={assignBadgeAction} className="grid gap-4">
                <MemberSelect members={members} label="Kind" />
                <FormField label="Badge" name="badgeTitle" placeholder="z. B. Mathe-Held" minLength={2} required />
                <IconPicker name="icon" value="🏅" />
                <FormField label="Beschreibung (optional)" name="badgeDescription" />
                <SelectField label="Sichtbar für" name="visibility" defaultValue={context.family.showPositiveBadgesToFamily ? "family" : "private"}>
                  <option value="family">Ganze Familie</option>
                  <option value="private">Nur Eltern und Kind</option>
                </SelectField>
                {!context.family.showPositiveBadgesToFamily ? <Hint>Familienweite Badges sind in den Einstellungen ausgeschaltet.</Hint> : null}
                <Button type="submit">Badge vergeben</Button>
              </form>
            </Drawer>
            <Drawer label="Belohnung anlegen" title="Belohnung anlegen" variant="secondary">
              <form action={createRewardAction} className="grid gap-4"><RewardFields /></form>
            </Drawer>
          </>
        ) : null}
      />

      {members.length === 0 ? <EmptyState title="Noch keine Kinder" description="Lege zuerst unter Familie Kinderprofile an." /> : null}

      <section aria-label="Rangliste" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {balances.map(({ member, points, xp, badges }, index) => (
          <Panel key={member.id} title={<>{index + 1}. <MemberName member={member} /></>} action={<strong className="text-lg text-emerald-700">{points}</strong>} className={member.id === context.childMemberId ? "border-emerald-400" : undefined}>
            {xp ? <p className="text-xs text-slate-500">{xp} XP gesammelt</p> : null}
            <div className="flex flex-wrap gap-1.5">
              {badges.length === 0 ? <span className="text-xs text-slate-400">Noch kein Badge</span> : null}
              {badges.map((badge) => <span key={badge.id} title={badge.description ?? undefined}><Badge tone="amber">{badge.icon} {badge.title}</Badge></span>)}
            </div>
            {canManage && badges.length > 0 ? (
              <Drawer label="Badges verwalten" title={`Badges von ${member.name}`} size="sm" variant="ghost" className="justify-self-start">
                {badges.map((badge) => (
                  <Row key={badge.id} title={`${badge.icon} ${badge.title}`} detail={badge.visibleToFamily ? "für die Familie sichtbar" : "nur Eltern und Kind"} end={<form action={deleteBadgeAction.bind(null, badge.id)}><ConfirmButton question={`Badge „${badge.title}“ entfernen?`}>Entfernen</ConfirmButton></form>} />
                ))}
              </Drawer>
            ) : null}
          </Panel>
        ))}
      </section>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title="Belohnungen" badge={rewards.length}>
          {rewards.length === 0 ? <Hint>Noch keine Belohnung angelegt.</Hint> : null}
          {rewards.map((reward) => (
            <Row
              key={reward.id}
              title={reward.title}
              detail={<>{reward.costPoints} Punkte{reward.description ? ` · ${reward.description}` : ""}</>}
              end={canManage ? (
                <>
                  <Drawer label="Einlösen" title={`${reward.title} einlösen`} size="sm" variant="secondary" disabled={members.length === 0}>
                    <form action={redeemRewardAction} className="grid gap-4">
                      <input type="hidden" name="rewardId" value={reward.id} />
                      <MemberSelect label="Kind" members={balances.map(({ member, points }) => ({ ...member, name: `${member.name} (${points} Punkte)` }))} />
                      <Button type="submit">Für {reward.costPoints} Punkte einlösen</Button>
                    </form>
                  </Drawer>
                  <Drawer label="Bearbeiten" title="Belohnung bearbeiten" size="sm" variant="ghost">
                    <form action={updateRewardAction.bind(null, reward.id)} className="grid gap-4"><RewardFields reward={reward} /></form>
                  </Drawer>
                  <form action={deactivateRewardAction.bind(null, reward.id)}><ConfirmButton question={`„${reward.title}“ entfernen?`}>Entfernen</ConfirmButton></form>
                </>
              ) : ownPoints >= reward.costPoints ? <Badge tone="green">erreicht</Badge> : <Badge>noch {reward.costPoints - ownPoints}</Badge>}
            />
          ))}
          {redemptions.length > 0 ? <h4 className="pt-2 text-sm font-semibold">Zuletzt eingelöst</h4> : null}
          {redemptions.map((redemption) => <Row key={redemption.id} title={redemption.reward.title} detail={redemption.member.name} end={`${redemption.costPoints} Punkte`} />)}
        </Panel>

        <Panel title={canManage ? "Punkteverlauf" : "Mein Punkteverlauf"}>
          {pointTransactions.length === 0 ? <Hint>Noch keine Punktebewegungen.</Hint> : null}
          {pointTransactions.map((transaction) => (
            <Row
              key={transaction.id}
              title={transaction.reason}
              detail={canManage ? transaction.member.name : undefined}
              end={<strong className={transaction.points > 0 ? "text-emerald-700" : "text-rose-700"}>{transaction.points > 0 ? "+" : ""}{transaction.points}</strong>}
            />
          ))}
        </Panel>
      </div>
    </div>
  );
}
