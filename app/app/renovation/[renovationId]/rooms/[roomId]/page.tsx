import Link from "next/link";
import { FloorPlanSvg } from "@/components/renovation/floorplan-svg";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { FormField, SelectField } from "@/components/ui/form-field";
import { Hint, PageHeader, Panel, Row, Stat } from "@/components/ui/page";
import { floorPlanWalls, markerTypeLabel, markerTypes, parsePoints, wallLabel } from "@/lib/floorplan";
import { getRenovationRoomDetail, renovationTaskStatusLabel, roomMetricsFromMillimeters } from "@/lib/renovation";
import { createFloorPlanMarkerAction, deleteFloorPlanMarkerAction, deleteRenovationRoomAction, updateRenovationRoomAction } from "../../../actions";

const german = (value: number) => value.toLocaleString("de-DE", { maximumFractionDigits: 2, useGrouping: false });
const meters = (value: number | null) => (value ? german(value / 1000) : "");

export default async function RenovationRoomPage({ params }: { params: Promise<{ renovationId: string; roomId: string }> }) {
  const { renovationId, roomId } = await params;
  const { project, room } = await getRenovationRoomDetail(renovationId, roomId);
  const metrics = roomMetricsFromMillimeters(room);
  const markers = room.floorPlan?.markers ?? [];
  const points = parsePoints(room.floorPlan?.pointsJson);
  const cut = points && room.lengthMm && room.widthMm ? { length: room.lengthMm / 1000 - points[3].x, width: room.widthMm / 1000 - points[3].y } : null;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={project.title}
        title={room.name}
        actions={(
          <>
            <Button asChild variant="secondary"><Link href={`/app/renovation/${project.id}`}>Zur Renovierung</Link></Button>
            <form action={deleteRenovationRoomAction.bind(null, project.id, room.id)}><ConfirmButton size="md" question={`${room.name} mit Grundriss löschen? Aufgaben bleiben ohne Raum erhalten.`}>Raum löschen</ConfirmButton></form>
          </>
        )}
      />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="grid gap-4">
          <FloorPlanSvg room={room} />
          {metrics ? (
            <section className="grid grid-cols-2 gap-3 xl:grid-cols-5">
              <Stat label="Bodenfläche" value={`${german(metrics.floorAreaM2)} m²`} />
              <Stat label="Bodenbelag" value={`${german(metrics.flooringWithWasteM2)} m²`} helper="mit 10 % Verschnitt" />
              <Stat label="Umfang" value={`${german(metrics.perimeterM)} m`} />
              <Stat label="Wandfläche" value={`${german(metrics.wallAreaM2)} m²`} helper="ohne Türen und Fenster" />
              <Stat label="Wandfarbe" value={`${german(metrics.paintLiters)} l`} helper="zwei Anstriche" />
            </section>
          ) : <Hint>Mit Länge, Breite und Höhe werden Flächen und Farbe berechnet.</Hint>}
          <Panel title="Markierungen" badge={markers.length}>
            {markers.length === 0 ? <Hint>Trage rechts Türen, Fenster, Steckdosen, Heizkörper oder Dachschrägen ein.</Hint> : null}
            {markers.map((marker) => (
              <Row
                key={marker.id}
                title={marker.label}
                detail={[markerTypeLabel(marker.type), marker.wall ? `Wand ${wallLabel(marker.wall)}` : null, marker.widthM ? `${german(marker.widthM)} m` : null].filter(Boolean).join(" · ")}
                end={<form action={deleteFloorPlanMarkerAction.bind(null, project.id, room.id, marker.id)}><Button type="submit" size="sm" variant="ghost">Entfernen</Button></form>}
              />
            ))}
          </Panel>
        </div>

        <div className="grid gap-4">
          <Panel title="Markierung eintragen">
            <form action={createFloorPlanMarkerAction.bind(null, project.id, room.id)} className="grid gap-3">
              <div className="grid grid-cols-2 gap-3">
                <SelectField label="Was?" name="type" defaultValue="DOOR">{markerTypes.map((type) => <option key={type} value={type}>{markerTypeLabel(type)}</option>)}</SelectField>
                <SelectField label="Wand" name="wall" defaultValue="TOP">{floorPlanWalls.map((wall) => <option key={wall} value={wall}>{wallLabel(wall)}</option>)}</SelectField>
                <FormField label="Abstand in m" name="offsetM" inputMode="decimal" placeholder="1,20" hint="Mitte, von links/oben" />
                <FormField label="Breite in m" name="widthM" inputMode="decimal" placeholder="0,90" hint="Dachschräge: Abstand der Linie zur Wand" />
              </div>
              <FormField label="Beschriftung (optional)" name="label" />
              <Button type="submit">Eintragen</Button>
            </form>
          </Panel>
          <Panel title="Raum bearbeiten">
            <form action={updateRenovationRoomAction.bind(null, project.id, room.id)} className="grid gap-3">
              <FormField label="Raumname" name="name" defaultValue={room.name} minLength={2} required />
              <input type="hidden" name="category" value={room.category} />
              <div className="grid grid-cols-3 gap-3">
                <FormField label="Länge m" name="lengthM" inputMode="decimal" defaultValue={meters(room.lengthMm)} />
                <FormField label="Breite m" name="widthM" inputMode="decimal" defaultValue={meters(room.widthMm)} />
                <FormField label="Höhe m" name="heightM" inputMode="decimal" defaultValue={meters(room.heightMm)} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <SelectField label="Form" name="shapeType" defaultValue={points ? "L_SHAPE" : "RECTANGLE"}>
                  <option value="RECTANGLE">Rechteck</option>
                  <option value="L_SHAPE">L-Form</option>
                </SelectField>
                <SelectField label="Status" name="status" defaultValue={room.status}>
                  {["OPEN", "PLANNED", "IN_PROGRESS", "BLOCKED", "DONE"].map((status) => <option key={status} value={status}>{renovationTaskStatusLabel(status)}</option>)}
                </SelectField>
                <FormField label="Ecke: Länge m" name="cutLengthM" inputMode="decimal" defaultValue={cut ? german(cut.length) : ""} hint="Nur L-Form: fehlt unten rechts" />
                <FormField label="Ecke: Breite m" name="cutWidthM" inputMode="decimal" defaultValue={cut ? german(cut.width) : ""} />
              </div>
              <Button type="submit">Raum speichern</Button>
            </form>
          </Panel>
        </div>
      </div>
    </div>
  );
}
