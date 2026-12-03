"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { DataTable, DataTableCell, DataTableEmpty, DataTableHead, StatusDot, type StatusTone } from "@/components/data";
import { ConfirmDialog } from "@/components/form";
import { Button } from "@/components/ui/button";
import { TableBody, TableHeader, TableRow } from "@/components/ui/table";
import { ApiError } from "@/lib/api";
import { generateDemand, type PlanningRun, type RunSchool } from "@/lib/api/planning-runs";
import { formatDate, formatSchoolYear } from "@/lib/format";
import { StageKpis } from "./stage-kpis";

const COLUMNS = 7;

const STATUS: Record<RunSchool["status"], { label: string; tone: StatusTone }> = {
  ok: { label: "vollständig", tone: "ok" },
  incomplete: { label: "lückenhaft", tone: "warn" },
  missing: { label: "1. Lehrjahr fehlt", tone: "bad" },
};

function gapsOf(school: RunSchool): string {
  const gaps = [
    school.classesWithoutDays ? `${school.classesWithoutDays} Klassen ohne Schultag` : null,
    school.withoutClass ? `${school.withoutClass} Lernende ohne Klasse` : null,
  ].filter(Boolean);
  return gaps.join(" · ");
}

type ClassesStageProps = {
  run: PlanningRun;
  schools: RunSchool[];
  /** Whether a demand exists (a new one replaces it and the drafts). */
  hasDemand: boolean;
  nextHref: string;
};

/**
 * Step 1 «Klassen»: every Berufsschule with the classes it delivered for the school year. The
 * planner opens a school to import its classes and goes on when the list looks complete; gaps
 * are shown, they do not block.
 */
export function ClassesStage({ run, schools, hasDemand, nextHref }: ClassesStageProps) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const editable = run.status === "draft";
  const year = formatSchoolYear(run.schoolYear);
  const complete = schools.filter((s) => s.status === "ok").length;
  const missing = schools.filter((s) => s.status === "missing").length;

  async function next() {
    setBusy(true);
    try {
      const rows = await generateDemand(run.id);
      toast.success(`${rows.reduce((n, d) => n + d.coursesNeeded, 0)} Kurse nötig für ${run.label}`);
      router.replace(nextHref, { scroll: false });
      router.refresh();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Bedarf konnte nicht berechnet werden.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="max-w-3xl text-[13px] text-muted-foreground">
        Die Berufsschulen liefern ihre Klassen für {year}: Lernende, Klasse und Schultag. Öffnen Sie eine Schule,
        um ihre Klassenlisten zu importieren. Sobald die Liste vollständig genug ist, geht es weiter zum Bedarf –
        er lässt sich später neu berechnen, wenn Klassen nachkommen.
      </p>
      <StageKpis
        kpis={[
          { label: "Berufsschulen", value: schools.length },
          { label: "vollständig", value: complete, tone: complete === schools.length ? "ok" : "default" },
          { label: "1. Lehrjahr fehlt", value: missing, tone: missing ? "bad" : "default" },
          { label: "Klassen", value: schools.reduce((n, s) => n + s.classes, 0) },
          { label: "Lernende", value: schools.reduce((n, s) => n + s.apprentices, 0), hint: `davon ${schools.reduce((n, s) => n + s.firstYear, 0)} im 1. Lehrjahr` },
        ]}
      />
      <DataTable>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <DataTableHead>Berufsschule</DataTableHead>
            <DataTableHead>ÜK-Standort</DataTableHead>
            <DataTableHead className="text-right">Klassen</DataTableHead>
            <DataTableHead className="text-right">Lernende</DataTableHead>
            <DataTableHead className="text-right">1. Lehrjahr {year}</DataTableHead>
            <DataTableHead>Stand</DataTableHead>
            <DataTableHead className="text-right">Letzter Import</DataTableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {schools.length === 0 ? (
            <DataTableEmpty colSpan={COLUMNS}>Keine aktive Berufsschule.</DataTableEmpty>
          ) : (
            schools.map((school) => (
              <TableRow key={school.id}>
                <DataTableCell>
                  <Link href={`/berufsschulen/${school.id}`} className="font-medium hover:underline">
                    {school.name}
                  </Link>
                </DataTableCell>
                <DataTableCell className="text-muted-foreground">{school.location?.name ?? "–"}</DataTableCell>
                <DataTableCell className="text-right font-mono text-xs tabular-nums">{school.classes}</DataTableCell>
                <DataTableCell className="text-right font-mono text-xs tabular-nums">{school.apprentices}</DataTableCell>
                <DataTableCell className="text-right font-mono text-xs tabular-nums">{school.firstYear}</DataTableCell>
                <DataTableCell>
                  <StatusDot tone={STATUS[school.status].tone} label={STATUS[school.status].label} />
                  {gapsOf(school) ? <div className="text-xs text-muted-foreground">{gapsOf(school)}</div> : null}
                </DataTableCell>
                <DataTableCell className="text-right">
                  <div className="inline-flex items-center gap-3">
                    <span className="font-mono text-xs text-muted-foreground tabular-nums">
                      {school.lastImportAt ? formatDate(school.lastImportAt) : "–"}
                    </span>
                    {editable ? (
                      <Button asChild size="sm" variant="outline">
                        <Link href={`/berufsschulen/${school.id}`}>Klassen importieren</Link>
                      </Button>
                    ) : null}
                  </div>
                </DataTableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </DataTable>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[13px] text-muted-foreground">
          {complete} von {schools.length} Schulen vollständig
          {missing ? ` · bei ${missing} fehlt das 1. Lehrjahr ${year}` : ""}
        </span>
        <div className="ms-auto flex items-center gap-2">
          {editable ? (
            <Button type="button" disabled={busy} onClick={() => (hasDemand ? setConfirmOpen(true) : next())}>
              {busy ? "Bedarf wird berechnet …" : hasDemand ? "Bedarf neu berechnen" : "Weiter: Bedarf berechnen"}
            </Button>
          ) : null}
          {hasDemand ? (
            <Button asChild variant={editable ? "outline" : "default"}>
              <Link href={nextHref} scroll={false}>
                Weiter: Bedarf
              </Link>
            </Button>
          ) : null}
        </div>
      </div>
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Bedarf neu berechnen?"
        description="Die Kursentwürfe dieses Laufs mit ihren Terminen, Anmeldungen und Ausbildern werden verworfen und aus den aktuellen Klassen neu berechnet."
        confirmLabel="Neu berechnen"
        onConfirm={next}
      />
    </div>
  );
}
