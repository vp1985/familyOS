import Link from "next/link";
import {
  createRelationshipContactAction,
  createRelationshipGiftIdeaAction,
  createRelationshipGiftListAction,
  createRelationshipPreferenceAction,
  deleteRelationshipContactAction,
  deleteRelationshipGiftIdeaAction,
  deleteRelationshipGiftListAction,
  deleteRelationshipPreferenceAction,
  mergeRelationshipContactAction,
  updateRelationshipContactAction,
  updateRelationshipGiftIdeaAction,
  updateRelationshipGiftIdeaStatusAction,
  updateRelationshipGiftListAction,
} from "@/app/app/relationships/actions";
import { BirthdayFields } from "@/components/relationships/birthday-fields";
import { MemberName } from "@/components/ui/member-icon";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Drawer } from "@/components/ui/drawer";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField, MemberSelect, SelectField, TextareaField } from "@/components/ui/form-field";
import { Badge, PageHeader, Panel } from "@/components/ui/page";
import { formatWallDate } from "@/lib/local-time";
import { memberContactRef, personAnchor } from "@/lib/people";
import { centsToInput, formatCents } from "@/lib/money";
import {
  buildPreferenceChips,
  getRelationshipsPageData,
  giftListVisibilityLabel,
  giftOccasionLabel,
  giftStatusLabel,
  preferenceCategoryLabel,
  relationshipTypeLabel,
} from "@/lib/relationships";

const giftStatuses = ["IDEA", "WANTED", "RESERVED", "BOUGHT", "DONE"] as const;
const relationshipTypes = ["FRIEND", "FAMILY", "NEIGHBOR", "SCHOOL_CLUB", "OTHER"] as const;
const preferenceCategories = ["DRINK", "FOOD", "HOBBY", "GIFT_IDEA", "ALLERGY", "MEDICAL_NOTE", "OTHER"] as const;
const occasions = ["BIRTHDAY", "CHRISTMAS", "EASTER", "SCHOOL", "OTHER"] as const;

type Contact = Awaited<ReturnType<typeof getRelationshipsPageData>>["contacts"][number];
type Member = Awaited<ReturnType<typeof getRelationshipsPageData>>["members"][number];
type GiftList = Contact["giftLists"][number];
type GiftIdea = GiftList["giftIdeas"][number];
type Members = Member[];

function ContactFields({ members, contact }: { members: Members; contact?: Contact }) {
  return (
    <>
      <FormField label="Name" name="name" placeholder="z. B. Max" defaultValue={contact?.name} minLength={2} required />
      <SelectField label="Beziehung" name="relationshipType" defaultValue={contact?.relationshipType ?? "FRIEND"}>{relationshipTypes.map((value) => <option key={value} value={value}>{relationshipTypeLabel(value)}</option>)}</SelectField>
      <MemberSelect members={members} name="relatedFamilyMemberId" label="Bezug" emptyLabel="Ganze Familie" defaultValue={contact?.relatedFamilyMemberId ?? ""} />
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-semibold">Geburtstag (optional)</legend>
        <BirthdayFields day={contact?.birthDay} month={contact?.birthMonth} year={contact?.birthYear} />
      </fieldset>
      <TextareaField label="Notiz (optional)" name="notes" placeholder="z. B. Schulfreund, Nachbarin" defaultValue={contact?.notes ?? undefined} />
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="playsChess" defaultChecked={contact?.playsChess} className="size-4" /> In der Schachuhr auswählbar</label>
      <Button type="submit">Person speichern</Button>
    </>
  );
}

function PreferenceForm({ contactId, own }: { contactId: string; own?: boolean }) {
  return (
    <form action={createRelationshipPreferenceAction} className="grid gap-4">
      <input type="hidden" name="contactId" value={contactId} />
      <div className="grid grid-cols-2 gap-3">
        <SelectField label="Kategorie" name="category" defaultValue="DRINK">{preferenceCategories.filter((value) => !own || value !== "GIFT_IDEA").map((value) => <option key={value} value={value}>{preferenceCategoryLabel(value)}</option>)}</SelectField>
        <SelectField label="Art" name="sentiment" defaultValue="LIKES">
          <option value="LIKES">mag</option>
          <option value="DISLIKES">mag nicht</option>
          <option value="NOTE">Hinweis</option>
        </SelectField>
      </div>
      <FormField label="Eintrag" name="label" placeholder="z. B. Apfelschorle, Erdnüsse" required />
      <FormField label="Notiz (optional)" name="notes" />
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="isFavorite" className="size-4" /> Favorit</label>
      <Button type="submit">Speichern</Button>
    </form>
  );
}

function GiftListForm({ contactId, list }: { contactId: string; list?: GiftList }) {
  return (
    <form action={list ? updateRelationshipGiftListAction.bind(null, list.id) : createRelationshipGiftListAction} className="grid gap-4">
      <input type="hidden" name="contactId" value={contactId} />
      <FormField label="Titel" name="title" placeholder="z. B. Geburtstag" defaultValue={list?.title} required />
      <div className="grid grid-cols-2 gap-3">
        <SelectField label="Anlass" name="occasion" defaultValue={list?.occasion ?? "BIRTHDAY"}>{occasions.map((value) => <option key={value} value={value}>{giftOccasionLabel(value)}</option>)}</SelectField>
        <FormField label="Datum (optional)" name="eventDate" type="date" defaultValue={list?.eventDate?.toISOString().slice(0, 10)} />
      </div>
      <SelectField label="Sichtbarkeit" name="visibility" defaultValue={list?.visibility ?? "HIDDEN_FROM_CHILDREN"} hint="Merkhilfe für Eltern. Kinder und Betreuung sehen diesen Bereich nie.">
        {(["HIDDEN_FROM_CHILDREN", "ORGANIZERS_ONLY", "FAMILY_INTERNAL"] as const).map((value) => <option key={value} value={value}>{giftListVisibilityLabel(value)}</option>)}
      </SelectField>
      <Button type="submit">Geschenkliste speichern</Button>
    </form>
  );
}

function GiftIdeaForm({ listId, idea }: { listId: string; idea?: GiftIdea }) {
  return (
    <form action={idea ? updateRelationshipGiftIdeaAction.bind(null, idea.id) : createRelationshipGiftIdeaAction} className="grid gap-4">
      <input type="hidden" name="giftListId" value={listId} />
      <FormField label="Geschenkidee" name="title" placeholder="z. B. Lego-Set" defaultValue={idea?.title} required />
      <FormField label="Link (optional)" name="url" type="url" placeholder="https://…" defaultValue={idea?.url ?? undefined} />
      <div className="grid grid-cols-3 gap-3">
        <FormField label="Preis in €" name="estimatedPrice" placeholder="29,99" inputMode="decimal" defaultValue={centsToInput(idea?.estimatedPriceCents)} />
        <SelectField label="Priorität" name="priority" defaultValue={String(idea?.priority ?? 3)}>
          <option value="1">1 hoch</option><option value="2">2</option><option value="3">3 normal</option><option value="4">4</option><option value="5">5 niedrig</option>
        </SelectField>
        <SelectField label="Status" name="status" defaultValue={idea?.status ?? "IDEA"}>{giftStatuses.map((value) => <option key={value} value={value}>{giftStatusLabel(value)}</option>)}</SelectField>
      </div>
      <FormField label="Notiz (optional)" name="notes" placeholder="Farbe, Größe, Laden …" defaultValue={idea?.notes ?? undefined} />
      <Button type="submit">Idee speichern</Button>
    </form>
  );
}

function GiftListCard({ list }: { list: GiftList }) {
  return (
    <div id={`gift-list-${list.id}`} className="scroll-mt-20 grid gap-2 rounded-2xl bg-violet-50 p-3 text-sm lg:rounded-xl">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-semibold">{list.title}</p>
          <p className="text-xs text-slate-600">{[giftOccasionLabel(list.occasion), list.eventDate ? formatWallDate(list.eventDate) : null, giftListVisibilityLabel(list.visibility)].filter(Boolean).join(" · ")}</p>
        </div>
        <Drawer label="Idee" title={`Idee für „${list.title}“`} size="sm" variant="secondary"><GiftIdeaForm listId={list.id} /></Drawer>
      </div>
      <div className="-ml-2 flex flex-wrap">
        <Drawer label="Liste bearbeiten" title="Geschenkliste bearbeiten" size="sm" variant="ghost"><GiftListForm contactId={list.contactId} list={list} /></Drawer>
        <form action={deleteRelationshipGiftListAction.bind(null, list.id)}><ConfirmButton question={`Geschenkliste „${list.title}“ mit allen Ideen löschen?`}>Liste löschen</ConfirmButton></form>
      </div>
      {list.giftIdeas.map((idea) => (
        <div key={idea.id} className="grid gap-1.5 rounded-xl bg-white px-3 py-2">
          <p className="font-medium break-words">{idea.url && /^https?:\/\//.test(idea.url) ? <a href={idea.url} target="_blank" rel="noreferrer" className="underline decoration-violet-300 underline-offset-2">{idea.title}</a> : idea.title}</p>
          <p className="text-xs text-slate-500">Priorität {idea.priority}{idea.estimatedPriceCents !== null ? ` · ${formatCents(idea.estimatedPriceCents)}` : ""}{idea.notes ? ` · ${idea.notes}` : ""}</p>
          <div className="flex flex-wrap items-center gap-1.5">
            <form action={updateRelationshipGiftIdeaStatusAction.bind(null, idea.id)} className="flex items-center gap-1.5">
              <select key={idea.status} name="status" defaultValue={idea.status} aria-label={`Status von ${idea.title}`} className="min-h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs">
                {giftStatuses.map((value) => <option key={value} value={value}>{giftStatusLabel(value)}</option>)}
              </select>
              <Button type="submit" size="sm" variant="ghost">Status setzen</Button>
            </form>
            <Drawer label="Bearbeiten" title="Geschenkidee bearbeiten" size="sm" variant="ghost"><GiftIdeaForm key={idea.updatedAt.getTime()} listId={list.id} idea={idea} /></Drawer>
            <form action={deleteRelationshipGiftIdeaAction.bind(null, idea.id)}><ConfirmButton question={`„${idea.title}“ löschen?`}>Löschen</ConfirmButton></form>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Vorlieben und Geschenklisten, für Familienmitglieder und alle anderen gleich. */
function PersonDetails({ contactRef, name, details, own, children }: { contactRef: string; name: string; own?: boolean; details: Pick<Contact, "preferences" | "giftLists" | "notes"> | null; children?: React.ReactNode }) {
  const preferences = details?.preferences ?? [];
  const chips = buildPreferenceChips(preferences);
  return (
    <>
      {details?.notes ? <p className="text-sm whitespace-pre-line text-slate-600">{details.notes}</p> : null}
      {chips.length > 0 ? (
        <div className="flex flex-wrap gap-1.5" aria-label="Vorlieben und Allergien">
          {chips.map((chip) => <Badge key={`${chip.category}-${chip.label}`} tone={chip.tone === "warning" ? "red" : chip.tone === "favorite" ? "green" : "slate"}>{preferenceCategoryLabel(chip.category)}: {chip.label}</Badge>)}
        </div>
      ) : null}
      {details?.giftLists.map((list) => <GiftListCard key={list.id} list={list} />)}
      {own ? <p className="text-sm text-slate-600">Geschenklisten für dich selbst zeigt FamilyOS dir nie. So bleibt jedes Geschenk eine Überraschung.</p> : null}
      <div className="flex flex-wrap gap-2">
        <Drawer label="Vorliebe / Allergie" title={`${name}: Vorlieben & Allergien`} size="sm" variant="secondary">
          <PreferenceForm contactId={contactRef} own={own} />
          {preferences.length > 0 ? <h3 className="mt-6 mb-2 text-sm font-semibold">Gespeichert</h3> : null}
          {preferences.map((preference) => (
            <form key={preference.id} action={deleteRelationshipPreferenceAction.bind(null, preference.id)} className="flex items-center justify-between gap-2 text-sm">
              <span>{preferenceCategoryLabel(preference.category)}: {preference.label}{preference.notes ? ` (${preference.notes})` : ""}</span>
              <Button type="submit" size="sm" variant="ghost">Entfernen</Button>
            </form>
          ))}
        </Drawer>
        {own ? null : <Drawer label="Geschenkliste" title={`Geschenkliste für ${name}`} size="sm" variant="secondary"><GiftListForm contactId={contactRef} /></Drawer>}
        {children}
      </div>
    </>
  );
}

function birthdayText({ birthDay, birthMonth, birthYear }: Contact) {
  if (!birthDay || !birthMonth) return null;
  return new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "long", year: birthYear ? "numeric" : undefined, timeZone: "UTC" }).format(new Date(Date.UTC(birthYear ?? 2000, birthMonth - 1, birthDay)));
}

function ContactCard({ contact, members }: { contact: Contact; members: Members }) {
  const birthday = birthdayText(contact);
  const sameName = members.filter((member) => member.name.trim().toLowerCase() === contact.name.trim().toLowerCase());
  return (
    <Panel id={personAnchor(contact.id)} title={contact.name} action={<Badge>{relationshipTypeLabel(contact.relationshipType)}</Badge>}>
      {sameName.length === 1 ? (
        <form action={mergeRelationshipContactAction.bind(null, contact.id)} className="grid justify-items-start gap-2 rounded-2xl bg-amber-50 p-3 text-sm text-amber-950 lg:rounded-xl">
          <p>{contact.name} gibt es auch als Familienmitglied. Ist das derselbe Mensch?</p>
          <ConfirmButton question={`${contact.name} mit dem Familienprofil zusammenführen? Das lässt sich nicht rückgängig machen.`}>Zusammenführen</ConfirmButton>
        </form>
      ) : null}
      {birthday ? <p className="text-sm text-slate-600">🎂 {birthday}</p> : null}
      {contact.relatedFamilyMember ? <p className="text-xs text-slate-500">Bezug: {contact.relatedFamilyMember.name}</p> : null}
      <PersonDetails contactRef={contact.id} name={contact.name} details={contact}>
        <Drawer label="Bearbeiten" title={`${contact.name} bearbeiten`} size="sm" variant="ghost">
          <form key={contact.updatedAt.getTime()} action={updateRelationshipContactAction.bind(null, contact.id)} className="grid gap-4"><ContactFields members={members} contact={contact} /></form>
        </Drawer>
        <form action={deleteRelationshipContactAction.bind(null, contact.id)}><ConfirmButton question={`${contact.name} überall löschen, auch Geburtstag, Vorlieben, Geschenklisten und Einladungen?`}>Löschen</ConfirmButton></form>
      </PersonDetails>
    </Panel>
  );
}

const grid = "grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-3";

export default async function RelationshipsPage() {
  const { context, members, contacts, unlinkedParents } = await getRelationshipsPageData();

  return (
    <div className="space-y-5">
      <PageHeader
        title="Beziehungen"
        description="Alle Menschen an einem Ort: mit Geburtstag, Vorlieben, Allergien und Geschenklisten."
        actions={(
          <Drawer label="Person hinzufügen" title="Person hinzufügen">
            <form action={createRelationshipContactAction} className="grid gap-4"><ContactFields members={members} /></form>
          </Drawer>
        )}
      />
      <section className="space-y-3">
        <h2 className="font-semibold">Freunde, Verwandte und Bekannte</h2>
        {contacts.length === 0 ? <EmptyState title="Noch niemand eingetragen" description="Einmal angelegt, kannst du die Person bei Geburtstagen, Planungen, Projekten und in der Schachuhr auswählen." /> : null}
        <div className={grid}>
          {contacts.map((contact) => <ContactCard key={contact.id} contact={contact} members={members} />)}
        </div>
      </section>
      {members.length > 0 ? (
        <section className="space-y-3">
          <h2 className="font-semibold">Familie</h2>
          {unlinkedParents > 0 ? (
            <div className="grid justify-items-start gap-2 rounded-2xl bg-amber-50 p-3 text-sm text-amber-950 lg:rounded-xl">
              <p>{unlinkedParents === 1 ? "Ein Elternzugang ist" : `${unlinkedParents} Elternzugänge sind`} noch mit keinem Profil verbunden. Bis dahin sind dort auch Geschenklisten für die eigene Person zu sehen.</p>
              <Button asChild size="sm" variant="secondary"><Link href="/app/family">Profil verbinden</Link></Button>
            </div>
          ) : null}
          <div className={grid}>
            {members.map((member) => (
              <Panel key={member.id} id={personAnchor(member.id)} title={<MemberName member={member} />}>
                <PersonDetails contactRef={memberContactRef(member.id)} name={member.name} details={member.ownContact} own={member.id === context.familyMemberId} />
              </Panel>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
