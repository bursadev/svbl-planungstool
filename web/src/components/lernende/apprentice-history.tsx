import { EmptyState } from "@/components/data/empty-state";
import { Card, CardContent } from "@/components/ui/card";
import type { ApprenticeHistoryEntry } from "@/lib/api/apprentices";
import { formatDateTime } from "@/lib/format";

const empty = <span className="text-muted-foreground">leer</span>;

/** Tab «Verlauf»: who corrected which field of the Lernende/r and when, newest first. */
export function ApprenticeHistory({ entries }: { entries: ApprenticeHistoryEntry[] }) {
  if (entries.length === 0) {
    return (
      <Card size="sm">
        <CardContent>
          <EmptyState>Noch keine Änderungen. Korrekturen an den Stammdaten erscheinen hier.</EmptyState>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card size="sm">
      <CardContent>
        <ol className="flex flex-col divide-y divide-border">
          {entries.map((entry) => (
            <li key={entry.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                <span className="text-sm font-medium">{entry.actor ?? "System"}</span>
                <time dateTime={entry.occurredAt} className="font-mono text-xs text-muted-foreground tabular-nums">
                  {formatDateTime(entry.occurredAt)}
                </time>
              </div>
              <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
                {entry.changes.map((change) => (
                  <div key={change.label} className="col-span-2 grid grid-cols-subgrid">
                    <dt className="text-muted-foreground">{change.label}</dt>
                    <dd className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                      <span className="break-all">{change.before ?? empty}</span>
                      <span aria-hidden className="text-muted-foreground">
                        →
                      </span>
                      <span className="sr-only">geändert zu</span>
                      <span className="break-all">{change.after ?? empty}</span>
                    </dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}
