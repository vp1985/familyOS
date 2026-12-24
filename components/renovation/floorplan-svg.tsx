import type { FloorPlanWall } from "@/lib/floorplan";
import { roomOutline } from "@/lib/renovation";

type FloorPlan = {
  shapeType: string;
  pointsJson: string | null;
  markers: Array<{ id: string; type: string; label: string; wall: string | null; xM: number | null; yM: number | null; widthM: number | null; note: string | null }>;
} | null;

type Room = {
  name: string;
  lengthMm: number | null;
  widthMm: number | null;
  heightMm: number | null;
  floorPlan: FloorPlan;
};

function meters(valueMm: number | null) {
  return valueMm ? valueMm / 1000 : null;
}

function formatM(value: number | null) {
  return value === null ? "—" : `${value.toLocaleString("de-DE", { maximumFractionDigits: 2 })} m`;
}

function markerColor(type: string) {
  if (type === "WINDOW") return "#2563eb";
  if (type === "DOOR") return "#f59e0b";
  if (type === "RADIATOR") return "#dc2626";
  if (type === "SOCKET") return "#b45309";
  return "#64748b";
}

export function FloorPlanSvg({ room }: { room: Room }) {
  const lengthM = meters(room.lengthMm) ?? 5;
  const widthM = meters(room.widthMm) ?? 3.5;
  const scale = Math.min(420 / lengthM, 260 / widthM);
  const roomWidth = lengthM * scale;
  const roomHeight = widthM * scale;
  const x = (560 - roomWidth) / 2;
  const y = (320 - roomHeight) / 2;
  const outline = roomOutline(room);
  const slopeLine = (wall: FloorPlanWall, distance: number) => {
    const d = distance * scale;
    if (wall === "TOP") return { x1: x, x2: x + roomWidth, y1: y + d, y2: y + d };
    if (wall === "BOTTOM") return { x1: x, x2: x + roomWidth, y1: y + roomHeight - d, y2: y + roomHeight - d };
    if (wall === "LEFT") return { x1: x + d, x2: x + d, y1: y, y2: y + roomHeight };
    return { x1: x + roomWidth - d, x2: x + roomWidth - d, y1: y, y2: y + roomHeight };
  };

  return (
    <div className="overflow-hidden rounded-3xl border border-slate-200 bg-slate-50">
      <svg viewBox="0 0 560 320" role="img" aria-label={`Grundriss ${room.name}`} className="h-auto w-full">
        <defs>
          <pattern id="renovation-grid" width="20" height="20" patternUnits="userSpaceOnUse">
            <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#e2e8f0" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="560" height="320" fill="url(#renovation-grid)" />
        {outline
          ? <polygon points={outline.map((point) => `${x + point.x * scale},${y + point.y * scale}`).join(" ")} fill="#ecfdf5" stroke="#0f172a" strokeWidth="8" strokeLinejoin="round" />
          : <rect x={x} y={y} width={roomWidth} height={roomHeight} rx="3" fill="#f8fafc" stroke="#94a3b8" strokeWidth="4" strokeDasharray="10 8" />}
        <text x={280} y={Math.max(18, y - 18)} textAnchor="middle" fontSize="15" fontWeight="800" fill="#334155">
          {formatM(meters(room.lengthMm))}
        </text>
        <text x={Math.max(30, x - 32)} y={160} textAnchor="middle" fontSize="15" fontWeight="800" fill="#334155" transform={`rotate(-90 ${Math.max(30, x - 32)} 160)`}>
          {formatM(meters(room.widthMm))}
        </text>
        {(room.floorPlan?.markers ?? []).map((marker) => {
          const color = markerColor(marker.type);
          if (marker.type === "SLOPE_LINE") {
            const line = slopeLine(marker.wall as FloorPlanWall, marker.widthM ?? 0);
            return (
              <g key={marker.id}>
                <line {...line} stroke={color} strokeWidth="3" strokeDasharray="8 6" />
                <text x={(line.x1 + line.x2) / 2 + 6} y={(line.y1 + line.y2) / 2 - 6} fontSize="12" fontWeight="700" fill={color}>{marker.label}</text>
              </g>
            );
          }
          const markerX = x + (marker.xM ?? 0) * scale;
          const markerY = y + (marker.yM ?? 0) * scale;
          const horizontal = marker.wall === "TOP" || marker.wall === "BOTTOM";
          const half = ((marker.widthM ?? 0) * scale) / 2;
          return (
            <g key={marker.id}>
              {half > 0
                ? <line x1={horizontal ? markerX - half : markerX} x2={horizontal ? markerX + half : markerX} y1={horizontal ? markerY : markerY - half} y2={horizontal ? markerY : markerY + half} stroke={color} strokeWidth="10" />
                : <circle cx={markerX} cy={markerY} r="8" fill="white" stroke={color} strokeWidth="4" />}
              <text x={marker.wall === "RIGHT" ? markerX - 14 : markerX + (horizontal ? 0 : 14)} y={marker.wall === "TOP" ? markerY + 24 : marker.wall === "BOTTOM" ? markerY - 14 : markerY + 5} textAnchor={horizontal ? "middle" : marker.wall === "RIGHT" ? "end" : "start"} fontSize="12" fontWeight="700" fill={color}>{marker.label}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
