import { EmptyState } from "@/components/data/empty-state";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import type { InstructorHistoryEntry } from "@/lib/api/instructors";
import { formatDateTime } from "@/lib/format";

const empty = <span className="text-muted-foreground">leer</span>;

const KIND_LABELS: Record<InstructorHistoryEntry["kind"], string> = {
  instructor: "Ausbilder",
  skills: "Skills",
  certificate: "Zertifikat",
  absence: "Abwesenheit",
  assignment: "Einsatz",
};

/**
 * Tab «Verlauf» of an Ausbilder, newest first: changes to the Ausbilder (field by field), its skills,
 * certificates, absences (also those it requested itself) and its assignments to courses.
 */
export function InstructorHistory({ entries }: { entries: InstructorHistoryEntry[] }) {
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
          {entries.map((entry) => {
            const showBefore = entry.action !== "create";
            return (
              <li key={entry.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                  <Badge variant="outline">{KIND_LABELS[entry.kind]}</Badge>
                  <span className="text-sm">
                    <span className="font-medium">{entry.actor ?? "System"}</span> {entry.summary}
                  </span>
                  <time dateTime={entry.occurredAt} className="font-mono text-xs text-muted-foreground tabular-nums">
                    {formatDateTime(entry.occurredAt)}
                  </time>
                </div>
                {entry.changes.length ? (
                  <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
                    {entry.changes.map((change) => (
                      <div key={change.label} className="col-span-2 grid grid-cols-subgrid">
                        <dt className="text-muted-foreground">{change.label}</dt>
                        <dd className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                          {showBefore ? (
                            <>
                              <span className="break-words">{change.before ?? empty}</span>
                              <span aria-hidden className="text-muted-foreground">
                                →
                              </span>
                              <span className="sr-only">geändert zu</span>
                            </>
                          ) : null}
                          <span className="break-words">{change.after ?? change.before ?? empty}</span>
                        </dd>
                      </div>
                    ))}
                  </dl>
                ) : null}
              </li>
            );
          })}
        </ol>
      </CardContent>
    </Card>
  );
}
