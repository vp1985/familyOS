import { hairColors, skinColors, type Avatar, type HairStyle } from "@/lib/avatars";

type Hair = { back?: React.ReactNode; front?: React.ReactNode; over?: React.ReactNode };

const dots = (points: Array<[number, number, number]>) => points.map(([cx, cy, r]) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} />);
/** Geflochtener Zopf aus versetzten Gliedern, unten mit Haargummi. */
const braid = (x: number, lean: number) => (
  <>
    {[0, 1, 2, 3].map((step) => <ellipse key={step} cx={x + step * lean} cy={38 + step * 5} rx={4.4 - step * 0.4} ry={3.6} />)}
    <path d={`M${x + 3.3 * lean - 2.2} 56 h4.4 l1 5.5 h-6.4z`} />
    <rect x={x + 3.3 * lean - 2.4} y={55} width={4.8} height={2} rx={1} fill="#e11d48" stroke="none" />
  </>
);

const centerPart = <path d="M32 14C25 15 20.5 20 19 32 14.5 20 20 9 32 9s17.5 11 13 23C43.5 20 39 15 32 14z" />;
const fringe = <path d="M18.5 30C14 17 20 8.5 32 8.500S50 17 45.5 30C45 26 44 24 43 22.5 36 25 28 25 21 22.5 20 24 19 26 18.5 30z" />;
const swept = <path d="M18.7 30C14.5 17 21 8.5 32 8.500S49.5 17 45.3 30C44.5 24 42 20.5 37 17.5 32 21 25 23 21 23 20 25 19 27 18.7 30z" />;

const hairParts: Record<HairStyle, Hair> = {
  "f-open": { back: <path d="M32 8.500C17 8.5 13.5 19 13.5 31c0 10-2 15-1.5 23h40c.5-8-1.5-13-1.5-23C50.5 19 47 8.5 32 8.500z" />, front: centerPart },
  "f-braid": { front: swept, over: braid(46, 0.6) },
  "f-pigtails": { front: centerPart, over: <>{braid(17, -0.9)}{braid(47, 0.9)}</> },
  "f-ponytail": { back: <path d="M39 9c9-6 18 1 17.5 14C56 33 58 38 53 47c-4-3-5.5-8-5-15 .4-8-1-14-9-16z" />, front: swept, over: <rect x="42" y="8.5" width="3.6" height="6" rx="1.5" transform="rotate(38 44 11)" fill="#e11d48" stroke="none" /> },
  "f-curls": {
    back: dots([[17, 22, 6.5], [14, 30, 6.5], [13.5, 39, 6.5], [17, 46, 6], [47, 22, 6.5], [50, 30, 6.5], [50.5, 39, 6.5], [47, 46, 6], [32, 12, 7]]),
    front: dots([[21, 20, 5], [25, 14, 5.5], [32, 12, 5.5], [39, 14, 5.5], [43, 20, 5]]),
  },
  "f-bob": { back: <path d="M32 8.500C18 8.5 13.5 18 13.5 30c0 7-.5 11-.5 14 4 2.5 9 2 11 1h16c2 1 7 1.5 11-1 0-3-.5-7-.5-14C50.5 18 46 8.5 32 8.500z" />, front: fringe },
  "f-bun": { back: <circle cx="32" cy="7.5" r="6.5" />, front: swept },
  "m-short": { front: <path d="M18.8 28C15.5 15 22 8.5 32.5 8.500S49 15 45.2 28C44.5 24.5 43.5 22.5 42.5 20.5 36 19 28 19 21.5 20.5 20.5 22.5 19.5 24.5 18.8 28z" /> },
  "m-part": { front: <><path d="M18.8 29C14.5 15 22 7.5 33 8c12 0 16.5 8 12.3 21C44.8 24 43.5 21 41.5 18.5 35 21.5 28 20 25 15.5 23 19 20 22 18.8 29z" /><path d="M25 15.500c.5-2.5 1.5-4.5 3.5-6" fill="none" strokeWidth="1.2" /></> },
  "m-undercut": { front: <><path opacity=".45" stroke="none" d="M18.8 29C16.5 20 18.5 14 23 12h18c4.5 2 6.5 8 4.3 17C44.8 24 44 21 43 19H21c-1 2-1.8 5-2.2 10z" /><path d="M20.5 19C17 9 26 3.5 36 5c9 0 12 6 7.5 14-7-3.5-16-3.5-23 0z" /></> },
  "m-curls": { front: dots([[19.5, 21, 3.8], [22, 15.5, 4.5], [28, 11.5, 5], [35.5, 11.5, 5], [42, 15.5, 4.5], [44.5, 21, 3.8], [32, 16, 4]]) },
  "m-long": { back: <path d="M32 8.500C18.5 8.5 14.5 18 15 30c0 6-1.5 10-2.5 14 4 1 7 .5 9-.5h21c2 1 5 1.5 9 .5-1-4-2.5-8-2.5-14C49.5 18 45.5 8.5 32 8.500z" />, front: centerPart },
  "m-buzz": { front: <path opacity=".6" stroke="none" d="M18.8 27C16.5 16 23 11.5 32 11.500S47.5 16 45.2 27C44 22 42 19.5 39.5 18.5 34 17.5 30 17.5 24.5 18.5 22 19.5 20 22 18.8 27z" /> },
  "m-bald": {},
};

/** Nur die Zeichnung. Der Name der Person steht immer daneben, darum ist sie für Vorlesehilfen unsichtbar. */
export function PersonAvatar({ avatar, className }: { avatar: Avatar; className?: string }) {
  const hair = hairColors.find(({ key }) => key === avatar.hair)!.hex;
  const skin = skinColors.find(({ key }) => key === avatar.skin)!.hex;
  const { back, front, over } = hairParts[avatar.style];
  const shirt = avatar.style.startsWith("m-") ? "#2563eb" : "#0d9488";
  const strands = { fill: hair, stroke: "#00000040", strokeWidth: 0.8, strokeLinejoin: "round" as const };
  return (
    <svg viewBox="4 0 56 64" aria-hidden="true" focusable="false" className={className}>
      <g {...strands}>{back}</g>
      <path d="M11 64c0-10 8-15 21-15s21 5 21 15z" fill={shirt} />
      <path d="M26.5 40h11v8.500c0 3-2 5-5.5 5s-5.5-2-5.5-5z" fill={skin} />
      <path d="M26.5 44c3 2.5 8 2.5 11 0v2.500c-3 2.3-8 2.3-11 0z" fill="#000" opacity=".12" />
      <circle cx="18.8" cy="31" r="3" fill={skin} /><circle cx="45.2" cy="31" r="3" fill={skin} />
      <ellipse cx="32" cy="29" rx="13.3" ry="15.8" fill={skin} stroke="#00000026" strokeWidth=".6" />
      {avatar.beard ? <path d="M18.8 30c-.5 11 4.5 18 13.2 18s13.7-7 13.2-18c-1.2 5-3 7-6 6.5-3-1.3-4.2-1.8-7.2-1.800s-4.2.5-7.2 1.800c-3 .5-4.8-1.5-6-6.500z" {...strands} /> : null}
      <circle cx="26.8" cy="29.5" r="1.8" fill="#1c1917" /><circle cx="37.2" cy="29.5" r="1.8" fill="#1c1917" />
      <path d="M24 25.300c1.6-1.2 3.8-1.2 5.2-.3M34.8 25c1.4-.9 3.6-.9 5.2.3" fill="none" stroke={hair} strokeWidth="1.3" strokeLinecap="round" />
      <path d="M27.5 37.800c2.5 2.6 6.5 2.6 9 0z" fill="#fff" stroke="#7f1d1d" strokeWidth=".8" strokeLinejoin="round" />
      <g {...strands}>{front}{over}</g>
    </svg>
  );
}
