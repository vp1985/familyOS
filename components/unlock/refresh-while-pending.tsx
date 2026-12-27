"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Lädt den Stand nach, solange noch geschaltet wird. */
export function RefreshWhilePending() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), 3000);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}
