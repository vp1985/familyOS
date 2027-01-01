import { Hint, PageHeader } from "@/components/ui/page";

export default function Loading() {
  return <div className="space-y-5"><PageHeader title="Training" /><Hint>Die Trainings werden geladen …</Hint></div>;
}
