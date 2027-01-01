import { Hint, PageHeader } from "@/components/ui/page";

export default function Loading() {
  return <div className="space-y-5"><PageHeader title="Rezept aus Link" /><Hint>Das Rezept wird gelesen …</Hint></div>;
}
