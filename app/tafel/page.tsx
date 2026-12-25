import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FamilyBoard } from "@/components/board/family-board";
import { getBoardAccess, getBoardData } from "@/lib/board";

export const metadata: Metadata = { title: "Familientafel" };

export default async function BoardPage() {
  const access = await getBoardAccess();
  if (!access) redirect("/login");
  return <FamilyBoard initial={await getBoardData(access.familyId)} isDevice={access.isDevice} />;
}
