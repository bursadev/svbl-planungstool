"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { GitForkIcon, SlidersHorizontalIcon } from "lucide-react";
import { toast } from "sonner";
import { DataTable, DataTableCell, DataTableEmpty, DataTableHead } from "@/components/data";
import { ConfirmDialog } from "@/components/form";
import { Button } from "@/components/ui/button";
import { TableBody, TableHeader, TableRow } from "@/components/ui/table";
import { ApiError } from "@/lib/api";
import { scheduleRun, staffRun, type PlanningRun, type RunCourse } from "@/lib/api/planning-runs";
import { cn } from "@/lib/utils";
import { FixDialog } from "./fix-dialog";
import { formatCourseDates } from "./format";
import { ScoringDialog } from "./scoring-dialog";
import { SearchTreeDialog } from "./search-tree-dialog";
import { StageKpis } from "./stage-kpis";

const COLUMNS = 9;
/** Rows rendered at once; a school year has a few thousand courses. */
const PAGE = 200;

type Filter = "all" | "open" | "flagged";

const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "Alle" },
  { value: "open", label: "Ohne Termin" },
  { value: "flagged", label: "Mit Hinweis" },
];

type CoursesStageProps = { run: PlanningRun; courses: RunCourse[]; prevHref: string; nextHref: string };

/**
 * Step 3 «Termine & Räume»: the run's draft courses with the date and room the search chose.
 * A course without a feasible date stays in the list with its reason and «Lösung finden»; a
 * soft problem (no free instructor in that week) is a yellow hint. Neither blocks the next step.
 */
export function CoursesStage({ run, courses, prevHref, nextHref }: CoursesStageProps) {
  const router = useRouter();
  const [busy, setBusy] = useState<"schedule" | "staff" | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [scoringOpen, setScoringOpen] = useState(false);
  const [fixing, setFixing] = useState<RunCourse | null>(null);
  const [tree, setTree] = useState<RunCourse | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [limit, setLimit] = useState(PAGE);
  const editable = run.status === "draft";
  const scheduled = courses.filter((c) => c.dates.length > 0);
  const open = courses.filter((c) => c.dates.length === 0);
  const flagged = scheduled.filter((c) => c.warnings.length > 0);
  const started = scheduled.length > 0 || open.some((c) => c.planningIssue !== null);
  const scores = scheduled.map((c) => c.score).filter((s): s is number => s !== null);
  const shown = filter === "open" ? open : filter === "flagged" ? flagged : courses;

  async function schedule() {
    setBusy("schedule");
    try {
      const result = await scheduleRun(run.id);
      toast.success(`${result.filter((c) => c.dates.length > 0).length} von ${result.length} Kursen terminiert`);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Kurse konnten nicht terminiert werden.");
    } finally {
      setBusy(null);
    }
  }

  async function next() {
    setBusy("staff");
    try {
      const result = await staffRun(run.id);
      toast.success(`${result.filter((c) => c.proposedInstructor).length} Kurse besetzt`);
      router.replace(nextHref, { scroll: false });
      router.refresh();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Besetzung fehlgeschlagen.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start gap-3">
        <p className="max-w-3xl text-[13px] text-muted-foreground">
          Die Suche gibt jedem Entwurf Termin und Raum: Wochen im Zeitfenster, ohne Schultag der Gruppe, mit freiem
          Raum und freien Geräten. Schwierigste Kurse zuerst; pro Ebene werden die besten Zweige weiterverfolgt und
          nach Score gewählt.
        </p>
        {editable ? (
          <Button type="button" variant="outline" className="ms-auto" onClick={() => setScoringOpen(true)}>
            <SlidersHorizontalIcon aria-hidden strokeWidth={1.5} />
            Gewichte
          </Button>
        ) : null}
      </div>
      {started ? (
        <StageKpis
          kpis={[
            { label: "Kurse", value: courses.length },
            { label: "terminiert", value: scheduled.length, tone: open.length === 0 ? "ok" : "default" },
            { label: "ohne Termin", value: open.length, tone: open.length ? "bad" : "default", hint: open.length ? "brauchen eine Entscheidung" : undefined },
            { label: "mit Hinweis", value: flagged.length, tone: flagged.length ? "warn" : "default" },
            {
              label: "Ø Score",
              value: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : "–",
              hint: "0–100, über alle Ebenen",
            },
          ]}
        />
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1" role="group" aria-label="Kurse filtern">
        {FILTERS.map((f) => (
          <Button
            key={f.value}
            type="button"
            size="sm"
            variant={filter === f.value ? "secondary" : "ghost"}
            aria-pressed={filter === f.value}
            onClick={() => {
              setFilter(f.value);
              setLimit(PAGE);
            }}
          >
            {f.label}
            <span className="font-mono text-xs text-muted-foreground tabular-nums">
              {f.value === "all" ? courses.length : f.value === "open" ? open.length : flagged.length}
            </span>
          </Button>
        ))}
        </div>
        <span className="text-[13px] text-muted-foreground">
          {started
            ? `${scheduled.length} von ${courses.length} Kursen terminiert · ${open.length} brauchen eine Entscheidung`
            : `${courses.length} Entwürfe warten auf Termin und Raum`}
        </span>
        <div className="ms-auto flex items-center gap-2">
          <Button asChild variant="outline">
            <Link href={prevHref} scroll={false}>
              Zurück
            </Link>
          </Button>
          {editable ? (
            <>
              <Button
                type="button"
                variant={started ? "outline" : "default"}
                disabled={busy !== null || courses.length === 0}
                onClick={() => (started ? setConfirmOpen(true) : schedule())}
              >
                {busy === "schedule" ? "Kurse werden terminiert …" : started ? "Neu terminieren" : "Kurse terminieren"}
              </Button>
              {started ? (
                <Button type="button" disabled={busy !== null || scheduled.length === 0} onClick={next}>
                  {busy === "staff" ? "Ausbilder werden zugeteilt …" : "Weiter: Ausbilder zuteilen"}
                </Button>
              ) : null}
            </>
          ) : (
            <Button asChild>
              <Link href={nextHref} scroll={false}>
                Weiter: Ausbilder
              </Link>
            </Button>
          )}
        </div>
      </div>
      <DataTable>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <DataTableHead>Modul</DataTableHead>
            <DataTableHead>Inhalt</DataTableHead>
            <DataTableHead>Standort</DataTableHead>
            <DataTableHead>KW</DataTableHead>
            <DataTableHead>Tage</DataTableHead>
            <DataTableHead>Raum</DataTableHead>
            <DataTableHead className="text-right">Plätze</DataTableHead>
            <DataTableHead className="text-right">Score</DataTableHead>
            <DataTableHead>Hinweis</DataTableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {shown.length === 0 ? (
            <DataTableEmpty colSpan={COLUMNS}>
              {courses.length === 0 ? "Noch keine Kursentwürfe: zuerst den Bedarf berechnen." : "Keine Kurse in dieser Auswahl."}
            </DataTableEmpty>
          ) : (
            shown.slice(0, limit).map((course) => {
              const bad = course.planningIssue !== null;
              const warn = !bad && course.warnings.length > 0;
              const pending = !bad && course.dates.length === 0;
              return (
                <TableRow key={course.id} className={cn(bad && "bg-bad-soft hover:bg-bad-soft", warn && "bg-warn-soft hover:bg-warn-soft")}>
                  <DataTableCell className="font-mono text-xs">{course.courseType.code}</DataTableCell>
                  <DataTableCell className="max-w-xs">
                    <div className="truncate">{course.courseType.name}</div>
                    <div className="text-xs text-muted-foreground">{course.cohort?.label}</div>
                  </DataTableCell>
                  <DataTableCell className="max-w-40 truncate">{course.location.name}</DataTableCell>
                  <DataTableCell className="font-mono text-xs tabular-nums">
                    {course.isoWeek === null ? "–" : `KW ${course.isoWeek}`}
                  </DataTableCell>
                  <DataTableCell className="whitespace-nowrap">{formatCourseDates(course.dates)}</DataTableCell>
                  <DataTableCell>{course.room?.name ?? "–"}</DataTableCell>
                  <DataTableCell className="text-right font-mono text-xs tabular-nums">
                    {course.booked}/{course.seats}
                  </DataTableCell>
                  <DataTableCell className="text-right font-mono text-xs tabular-nums">{course.score ?? "–"}</DataTableCell>
                  <DataTableCell className="w-[28rem] max-w-[28rem] whitespace-normal">
                    <div className="flex items-start gap-2">
                      <span className={cn("line-clamp-2 min-w-0 text-xs", bad ? "text-bad" : warn ? "text-foreground" : "text-muted-foreground")}>
                        {bad
                          ? course.planningIssue
                          : pending
                            ? "Entwurf ohne Termin"
                            : [...course.warnings, ...course.reasons].join(" · ")}
                      </span>
                      <div className="ms-auto flex shrink-0 items-center gap-1">
                        {bad && editable ? (
                          <Button type="button" size="sm" variant="outline" onClick={() => setFixing(course)}>
                            Lösung finden
                          </Button>
                        ) : null}
                        {started ? (
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            aria-label={`Suchbaum für ${course.courseType.code} zeigen`}
                            title="Suchbaum"
                            onClick={() => setTree(course)}
                          >
                            <GitForkIcon aria-hidden strokeWidth={1.5} />
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  </DataTableCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </DataTable>
      {shown.length > limit ? (
        <div className="flex items-center justify-center gap-3 text-[13px] text-muted-foreground">
          {limit} von {shown.length} Kursen
          <Button type="button" size="sm" variant="outline" onClick={() => setLimit(limit + PAGE)}>
            Weitere {Math.min(PAGE, shown.length - limit)} zeigen
          </Button>
        </div>
      ) : null}
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Kurse neu terminieren?"
        description="Termine, Räume, Anmeldungen und Ausbilder dieses Laufs werden verworfen und mit den aktuellen Gewichten neu berechnet; von Hand übernommene Lösungen gehen verloren."
        confirmLabel="Neu terminieren"
        onConfirm={schedule}
      />
      <ScoringDialog open={scoringOpen} onOpenChange={setScoringOpen} />
      <FixDialog runId={run.id} course={fixing} onClose={() => setFixing(null)} />
      <SearchTreeDialog runId={run.id} course={tree} onClose={() => setTree(null)} />
    </div>
  );
}
