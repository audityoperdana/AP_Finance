import { Card } from "@/components/ui";

export function ComingSoon({ phase, points }: { phase: string; points: string[] }) {
  return (
    <Card>
      <p className="text-sm font-semibold text-brand">{phase}</p>
      <p className="mt-1 text-sm text-ink-2">Modul ini sedang dibangun. Yang akan tersedia:</p>
      <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">{points.map((p) => <li key={p}>{p}</li>)}</ul>
    </Card>
  );
}
