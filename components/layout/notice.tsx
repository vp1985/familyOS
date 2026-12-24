"use client";

import { useSearchParams } from "next/navigation";
import { errorMessage } from "@/lib/notices";

/** Zeigt Fehler und Bestätigungen aller Seiten an derselben Stelle. */
export function Notice() {
  const params = useSearchParams();
  const error = params.get("error");
  if (error) return <p role="alert" className="mb-4 rounded-2xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900 ring-1 ring-amber-200">{errorMessage(error)}</p>;
  if (params.has("saved")) return <p role="status" className="mb-4 rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900 ring-1 ring-emerald-200">Gespeichert.</p>;
  return null;
}
