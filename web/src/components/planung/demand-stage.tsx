"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { DataTable, DataTableCell, DataTableEmpty, DataTableHead } from "@/components/data";
import { ConfirmDialog } from "@/components/form";
import { Button } from "@/components/ui/button";
import { TableBody, TableHeader, TableRow } from "@/components/ui/table";
import { ApiError } from "@/lib/api";
import { generateDemand, scheduleRun, type DemandRow, type PlanningRun } from "@/lib/api/planning-runs";
import { LANGUAGE_SHORT_LABELS } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { formatPeriod, schoolDaysLabel } from "./labels";
import { StageKpis } from "./stage-kpis";

const COLUMNS = 7;

type DemandStageProps = {
  run: PlanningRun;
  demand: DemandRow[];
  /** Whether drafts already have dates (a new demand drops them). */
  hasCourses: boolean;
  prevHref: string;
  nextHref: string;
};

/** Step 2 «Bedarf»: how many courses each group needs and where; every needed course exists as a draft without dates. */
export function DemandStage({ run, demand, hasCourses, prevHref, nextHref }: DemandStageProps) {
  const router = useRouter();
  const [busy, setBusy] = useState<"demand" | "courses" | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const editable = run.status === "draft";

  async function generate() {
    setBusy("demand");
    try {
      const rows = await generateDemand(run.id);
      toast.success(`${rows.reduce((n, d) => n + d.coursesNeeded, 0)} Kurse nötig für ${run.label}`);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Bedarf konnte nicht berechnet werden.");
    } finally {
      setBusy(null);
    }
  }

  async function next() {
    setBusy("courses");
    try {
      const courses = await scheduleRun(run.id);
      const placed = courses.filter((c) => c.dates.length > 0).length;
      toast.success(`${placed} von ${courses.length} Kursen terminiert`);
      router.replace(nextHref, { scroll: false });
      router.refresh();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Kurse konnten nicht terminiert werden.");
    } finally {
      setBusy(null);
    }
  }

  const summary = run.demandSummary;
  const kpis = demand.length
    ? [
        { label: "Lernende", value: run.counts.apprentices },
        { label: "Module", value: new Set(demand.map((d) => d.module.id)).size },
        { label: "Kursentwürfe", value: run.counts.coursesDraft, hint: "ohne Termin, bis Schritt 3" },
        { label: "Kurstage", value: demand.reduce((n, d) => n + d.coursesNeeded * d.module.durationDays, 0) },
        {
          label: "Nachholer",
          value: summary?.catchUps ?? 0,
          tone: summary?.catchUps ? ("warn" as const) : ("default" as const),
          hint: "nicht eingeplant (Entscheid 4)",
        },
      ]
    : [];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="max-w-3xl text-[13px] text-muted-foreground">
          Lernende je Jahrgang, Modul und Schultag-Gruppe. Der Standort ergibt sich aus der Berufsschule, die Kurszahl
          aus der maximalen Teilnehmerzahl, dem grössten passenden Raum und der Reserve; freie Plätze bestehender
          Kurse werden angerechnet. Jeder nötige Kurs wird als Entwurf ohne Termin angelegt.
        </p>
        {editable ? (
          <Button
            type="button"
            className="ms-auto"
            disabled={busy !== null}
            onClick={() => (hasCourses ? setConfirmOpen(true) : generate())}
          >
            {demand.length ? "Bedarf neu berechnen" : `Bedarf für ${run.label} berechnen`}
          </Button>
        ) : null}
      </div>

      {summary?.skippedVariantModules.length || summary?.apprenticesWithoutClass ? (
        <div className="rounded-lg bg-warn-soft px-3 py-2 text-[13px]">
          {summary.skippedVariantModules.length ? (
            <div>
              Nicht geplant (Zuordnung Schule → Variante fehlt): {summary.skippedVariantModules.join(", ")}
            </div>
          ) : null}
          {summary.apprenticesWithoutClass ? (
            <div>{summary.apprenticesWithoutClass} Lernende ohne Klasse – ihre ÜK-Tage können auf Schultage fallen.</div>
          ) : null}
        </div>
      ) : null}

      {demand.length ? (
        <>
          <StageKpis kpis={kpis} />
          <DataTable>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <DataTableHead>Jahrgang</DataTableHead>
                <DataTableHead>Modul</DataTableHead>
                <DataTableHead>Inhalt</DataTableHead>
                <DataTableHead>Standort</DataTableHead>
                <DataTableHead>Schultag</DataTableHead>
                <DataTableHead className="text-right">Lernende</DataTableHead>
                <DataTableHead className="text-right">Kurse</DataTableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {demand.map((row) => (
                <TableRow key={row.id}>
                  <DataTableCell className="font-mono text-xs">{row.cohort.label}</DataTableCell>
                  <DataTableCell className="font-mono text-xs">{row.module.code}</DataTableCell>
                  <DataTableCell className="max-w-xs">
                    <div className="truncate">{row.module.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {row.module.semester}. Semester · {formatPeriod(row.window.startsOn, row.window.endsOn)} ·{" "}
                      {row.module.durationDays}{" "}
                      {row.module.durationDays === 1 ? "Tag" : "Tage"} · {LANGUAGE_SHORT_LABELS[row.language]}
                    </div>
                  </DataTableCell>
                  <DataTableCell className="max-w-40 truncate">{row.location.name}</DataTableCell>
                  <DataTableCell>
                    <span
                      className={cn(
                        "inline-block rounded bg-muted px-1.5 py-0.5 text-xs",
                        row.blockedWeekdays.length === 0 && "text-warn",
                      )}
                    >
                      {schoolDaysLabel(row.blockedWeekdays)}
                    </span>
                    <div className="text-xs text-muted-foreground">ÜK an anderen Tagen</div>
                  </DataTableCell>
                  <DataTableCell className="text-right font-mono text-xs tabular-nums">
                    {row.participantCount}
                    {row.existingFreeSeats ? (
                      <div className="text-muted-foreground" title="Freie Plätze bestehender Kurse angerechnet">
                        +{row.existingFreeSeats} bestehend
                      </div>
                    ) : null}
                  </DataTableCell>
                  <DataTableCell className="text-right font-mono text-xs tabular-nums">{row.coursesNeeded}</DataTableCell>
                </TableRow>
              ))}
              {demand.length === 0 ? <DataTableEmpty colSpan={COLUMNS}>Kein Bedarf.</DataTableEmpty> : null}
            </TableBody>
          </DataTable>
          {editable ? (
            <div className="flex justify-end gap-2">
              <Button asChild variant="outline">
                <Link href={prevHref} scroll={false}>
                  Zurück
                </Link>
              </Button>
              {hasCourses ? (
                <Button asChild variant="outline">
                  <Link href={nextHref} scroll={false}>
                    Weiter: Termine
                  </Link>
                </Button>
              ) : null}
              <Button type="button" disabled={busy !== null} onClick={next}>
                {busy === "courses"
                  ? "Kurse werden terminiert …"
                  : hasCourses
                    ? "Neu terminieren"
                    : "Weiter: Kurse terminieren"}
              </Button>
            </div>
          ) : null}
        </>
      ) : (
        <div className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-[13px] text-muted-foreground">
          Noch kein Bedarf für {run.label} berechnet.
        </div>
      )}

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Bedarf neu berechnen?"
        description="Die Kursentwürfe dieses Laufs mit ihren Terminen, Anmeldungen und Ausbildern werden verworfen und aus dem neuen Bedarf neu berechnet."
        confirmLabel="Neu berechnen"
        onConfirm={generate}
      />
    </div>
  );
}
