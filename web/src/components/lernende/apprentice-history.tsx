import { EmptyState } from "@/components/data/empty-state";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { ApprenticeHistoryEntry } from "@/lib/api/apprentices";
import { formatDateTime } from "@/lib/format";

const empty = <span className="text-muted-foreground">leer</span>;

const KIND_LABELS: Record<ApprenticeHistoryEntry["kind"], string> = {
  created: "Manuell erfasst",
  imported: "Importiert",
  updated: "Geändert",
};

/**
 * Tab «Verlauf», newest first: how the Lernende/r came in (manually or by import, with the values it
 * started with) and every later correction as old → new.
 */
export function ApprenticeHistory({
  entries,
}: {
  entries: ApprenticeHistoryEntry[];
}) {
  if (entries.length === 0) {
    return (
      <Card size="sm">
        <CardContent>
          <EmptyState>Noch keine Einträge.</EmptyState>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card size="sm">
      <CardContent>
        <ol className="flex flex-col divide-y divide-border">
          {entries.map((entry) => (
            <li
              key={entry.id}
              className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0"
            >
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                <Badge variant="outline">{KIND_LABELS[entry.kind]}</Badge>
                <span className="text-sm font-medium">
                  {entry.actor ??
                    (entry.kind === "imported" ? "Import" : "System")}
                </span>
                <time
                  dateTime={entry.occurredAt}
                  className="font-mono text-xs text-muted-foreground tabular-nums"
                >
                  {formatDateTime(entry.occurredAt)}
                </time>
              </div>
              <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
                {entry.changes.map((change) => (
                  <div
                    key={change.label}
                    className="col-span-2 grid grid-cols-subgrid"
                  >
                    <dt className="text-muted-foreground">{change.label}</dt>
                    <dd className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                      {entry.kind === "updated" ? (
                        <>
                          <span className="break-all">
                            {change.before ?? empty}
                          </span>
                          <span aria-hidden className="text-muted-foreground">
                            →
                          </span>
                          <span className="sr-only">geändert zu</span>
                        </>
                      ) : null}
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
