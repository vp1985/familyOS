import type { UnlockChild } from "@/lib/screen-time";

/** Minuten je Kategorie. `title` sagt, ob freigeschaltet oder genutzt. */
export function UnlockStats({ title, stats }: { title: string; stats: UnlockChild["stats"] }) {
  const most = Math.max(1, ...stats.map((row) => row.week));
  return (
    <table className="w-full text-sm">
      <thead className="text-xs text-slate-500"><tr><th className="py-1 text-left font-medium">{title}</th><th className="w-20 text-right font-medium">Heute</th><th className="w-20 text-right font-medium">7 Tage</th></tr></thead>
      <tbody>
        {stats.map((row) => (
          <tr key={row.id} className="border-t border-slate-100">
            <td className="py-2"><div className="font-medium break-words">{row.name}</div><div className="mt-1 h-1.5 rounded-full bg-emerald-500" style={{ width: `${Math.max(3, (row.week / most) * 100)}%` }} /></td>
            <td className="text-right tabular-nums">{row.today} Min.</td>
            <td className="text-right tabular-nums">{row.week} Min.</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
