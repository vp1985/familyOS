import type { RenovationPoint } from "@/lib/renovation";

/** Reine Geometrie für Grundrisse. Ursprung ist oben links, alle Werte in Metern. */
export const floorPlanWalls = ["TOP", "RIGHT", "BOTTOM", "LEFT"] as const;
export type FloorPlanWall = (typeof floorPlanWalls)[number];

export const markerTypes = ["DOOR", "WINDOW", "SOCKET", "RADIATOR", "WATER", "DRAIN", "NOTE", "SLOPE_LINE"] as const;
export type FloorPlanMarkerType = (typeof markerTypes)[number];

const wallLabels: Record<FloorPlanWall, string> = { TOP: "oben", RIGHT: "rechts", BOTTOM: "unten", LEFT: "links" };
const markerLabels: Record<FloorPlanMarkerType, string> = {
  DOOR: "Tür", WINDOW: "Fenster", SOCKET: "Steckdose", RADIATOR: "Heizkörper", WATER: "Wasser", DRAIN: "Abfluss", NOTE: "Notiz", SLOPE_LINE: "Dachschräge",
};
/** Übliche Höhen für die grobe Wandflächenberechnung. */
const openingHeights: Partial<Record<FloorPlanMarkerType, number>> = { DOOR: 2, WINDOW: 1.2 };

export function wallLabel(wall: string) {
  return wallLabels[wall as FloorPlanWall] ?? wall;
}

export function markerTypeLabel(type: string) {
  return markerLabels[type as FloorPlanMarkerType] ?? type;
}

/** L-Form: Rechteck, dem unten rechts ein Stück fehlt. */
export function lShapePoints(length: number, width: number, cutLength: number, cutWidth: number): RenovationPoint[] | null {
  if (!(cutLength > 0 && cutLength < length && cutWidth > 0 && cutWidth < width)) return null;
  return [
    { x: 0, y: 0 },
    { x: length, y: 0 },
    { x: length, y: width - cutWidth },
    { x: length - cutLength, y: width - cutWidth },
    { x: length - cutLength, y: width },
    { x: 0, y: width },
  ];
}

export function rectanglePoints(length: number, width: number): RenovationPoint[] {
  return [{ x: 0, y: 0 }, { x: length, y: 0 }, { x: length, y: width }, { x: 0, y: width }];
}

export function parsePoints(pointsJson: string | null | undefined): RenovationPoint[] | null {
  if (!pointsJson) return null;
  try {
    const value: unknown = JSON.parse(pointsJson);
    if (!Array.isArray(value) || value.length < 3) return null;
    return value.every((point) => Number.isFinite(point?.x) && Number.isFinite(point?.y)) ? value as RenovationPoint[] : null;
  } catch {
    return null;
  }
}

export function wallLength(points: RenovationPoint[], wall: FloorPlanWall) {
  const maxX = Math.max(...points.map((point) => point.x));
  const maxY = Math.max(...points.map((point) => point.y));
  const onWall = points.filter((point) => (wall === "TOP" ? point.y === 0 : wall === "BOTTOM" ? point.y === maxY : wall === "LEFT" ? point.x === 0 : point.x === maxX));
  const values = onWall.map((point) => (wall === "TOP" || wall === "BOTTOM" ? point.x : point.y));
  return Math.max(...values) - Math.min(...values);
}

/** Punkt auf der Wand, gemessen von links bzw. von oben. Werte hinter dem Wandende rutschen ans Ende. */
export function pointOnWall(points: RenovationPoint[], wall: FloorPlanWall, offset: number): RenovationPoint {
  const maxX = Math.max(...points.map((point) => point.x));
  const maxY = Math.max(...points.map((point) => point.y));
  const position = Math.min(Math.max(offset, 0), wallLength(points, wall));
  if (wall === "TOP") return { x: position, y: 0 };
  if (wall === "BOTTOM") return { x: position, y: maxY };
  if (wall === "LEFT") return { x: 0, y: position };
  return { x: maxX, y: position };
}

export function openingAreaM2(markers: Array<{ type: string; widthM: number | null }>) {
  return markers.reduce((sum, marker) => sum + (marker.widthM ?? 0) * (openingHeights[marker.type as FloorPlanMarkerType] ?? 0), 0);
}
