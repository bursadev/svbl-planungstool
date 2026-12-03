"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { DownloadIcon, FileUpIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cohortChoices, parseCohortKey } from "@/lib/format";
import { ApiError } from "@/lib/api/request";
import { downloadCsv } from "@/lib/api/tabular";
import { importApprentices, type ApprenticeImportReport, type ApprenticeMatch } from "@/lib/api/vocational-schools";

const MATCH_LABELS: Record<ApprenticeMatch, string> = {
  ahv: "über AHV-Nummer",
  email: "über E-Mail",
  birthDate: "über Name und Geburtsdatum",
  name: "über Name (bisher ohne Geburtsdatum)",
};

type ApprenticeImportDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Preselected Jahrgang: the class's (`efz:2026`), or none. */
  defaultCohort?: string;
  /** Every row goes into this class; the template is named after it. */
  schoolClass: { id: string; code: string };
};

/** The file's bytes as base64, for the JSON body. */
async function toBase64(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

/**
 * «Lernende importieren» on a class page: the Excel file a Berufsschule filled in from the SVBL
 * template for this class, all of one Jahrgang. Choosing the file runs the check and lists what
 * would happen (new, changed with what) or every error by Excel row; only a file without errors can
 * be imported.
 */
export function ApprenticeImportDialog({
  open,
  onOpenChange,
  defaultCohort,
  schoolClass,
}: ApprenticeImportDialogProps) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [cohort, setCohort] = useState(defaultCohort ?? "");
  const [file, setFile] = useState<{ name: string; data: string } | null>(null);
  const [report, setReport] = useState<ApprenticeImportReport | null>(null);
  const [busy, setBusy] = useState(false);

  function reset() {
    setFile(null);
    setReport(null);
    setCohort(defaultCohort ?? "");
    if (input.current) input.current.value = "";
  }

  async function check(next: { name: string; data: string } | null, nextCohort: string) {
    const jahrgang = parseCohortKey(nextCohort);
    if (!next || !jahrgang) return;
    setBusy(true);
    setReport(null);
    try {
      setReport(await importApprentices(schoolClass.id, { file: next.data, fileName: next.name, ...jahrgang }, true));
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Die Datei konnte nicht geprüft werden.");
    } finally {
      setBusy(false);
    }
  }

  async function write() {
    const jahrgang = parseCohortKey(cohort);
    if (!file || !jahrgang) return;
    setBusy(true);
    try {
      const result = await importApprentices(
        schoolClass.id,
        { file: file.data, fileName: file.name, ...jahrgang },
        false,
      );
      if (!result.written) {
        setReport(result);
        return;
      }
      toast.success(`Lernende importiert: ${result.created} neu, ${result.updated} geändert`);
      reset();
      onOpenChange(false);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Unerwarteter Fehler.");
    } finally {
      setBusy(false);
    }
  }

  async function downloadTemplate() {
    try {
      await downloadCsv(`/apprentices/import-template.xlsx?klasse=${encodeURIComponent(schoolClass.code)}`);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Download fehlgeschlagen.");
    }
  }

  const hasErrors = !!report && (report.errors.length > 0 || report.moreErrors > 0);
  const changes = report ? report.created + report.updated : 0;
  const listed = report?.rows.filter((row) => row.action !== "unchanged") ?? [];

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (busy) return;
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-[680px]">
        <DialogHeader>
          <DialogTitle>Lernende der Klasse {schoolClass.code} importieren</DialogTitle>
          <DialogDescription>
            Excel-Datei der Berufsschule nach der SVBL-Vorlage (auch CSV). Bekannte Lernende werden über AHV-Nummer,
            E-Mail oder Name und Geburtsdatum erkannt und aktualisiert, alle anderen neu angelegt. Leere Zellen ändern
            nichts; Lernende, die in der Datei fehlen, bleiben unverändert.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="import-cohort">Jahrgang aller Lernenden in der Datei</Label>
          <Select
            value={cohort}
            onValueChange={(next) => {
              setCohort(next);
              void check(file, next);
            }}
          >
            <SelectTrigger id="import-cohort" className="w-56">
              <SelectValue placeholder="Jahrgang wählen" />
            </SelectTrigger>
            <SelectContent>
              {cohortChoices().map((choice) => (
                <SelectItem key={choice.value} value={choice.value} className="font-mono tabular-nums">
                  {choice.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={input}
            type="file"
            accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
            className="sr-only"
            id="apprentice-import-file"
            onChange={async (event) => {
              const chosen = event.target.files?.[0];
              if (!chosen) return;
              const next = { name: chosen.name, data: await toBase64(chosen) };
              setFile(next);
              await check(next, cohort);
            }}
          />
          <Button variant="outline" disabled={busy} onClick={() => input.current?.click()}>
            <FileUpIcon data-icon="inline-start" />
            {file ? "Andere Datei wählen" : "Datei wählen"}
          </Button>
          <Button variant="ghost" onClick={downloadTemplate}>
            <DownloadIcon data-icon="inline-start" />
            Vorlage herunterladen
          </Button>
          {file ? <span className="truncate text-[13px] text-muted-foreground">{file.name}</span> : null}
        </div>

        {file && !cohort ? (
          <p className="text-[13px] text-muted-foreground">Jahrgang wählen, um die Datei zu prüfen.</p>
        ) : null}
        {busy && !report ? <p className="text-[13px] text-muted-foreground">Datei wird geprüft…</p> : null}

        {report ? (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-4 gap-2 text-center">
              <Stat label="Zeilen" value={report.total} />
              <Stat label="neu" value={report.created} />
              <Stat label="geändert" value={report.updated} />
              <Stat label="unverändert" value={report.unchanged} />
            </div>
            {hasErrors ? (
              <div className="flex flex-col gap-1.5">
                <p className="text-[13px] font-medium text-destructive">
                  {report.errors.length + report.moreErrors} Fehler – es wird nichts gespeichert. Datei korrigieren und
                  erneut wählen.
                </p>
                <div className="max-h-64 overflow-y-auto rounded-lg ring-1 ring-foreground/10">
                  <table className="w-full text-[13px]">
                    <thead className="sticky top-0 bg-card text-left text-[11px] tracking-[0.06em] text-muted-foreground uppercase">
                      <tr>
                        <th className="px-3 py-1.5 font-medium">Zeile</th>
                        <th className="px-3 py-1.5 font-medium">Spalte</th>
                        <th className="px-3 py-1.5 font-medium">Fehler</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {report.errors.map((error, i) => (
                        <tr key={i}>
                          <td className="px-3 py-1.5 font-mono tabular-nums">{error.line}</td>
                          <td className="px-3 py-1.5">{error.column ?? "–"}</td>
                          <td className="px-3 py-1.5">{error.message}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {report.moreErrors ? (
                  <p className="text-xs text-muted-foreground">… und {report.moreErrors} weitere Fehler.</p>
                ) : null}
              </div>
            ) : changes > 0 ? (
              <>
                <div className="max-h-64 overflow-y-auto rounded-lg text-[13px] ring-1 ring-foreground/10">
                  <ul className="divide-y">
                    {listed.map((row) => (
                      <li key={row.line} className="flex flex-col gap-0.5 px-3 py-1.5">
                        <div className="flex justify-between gap-3">
                          <span className="truncate font-medium">{row.label}</span>
                          <span className="shrink-0 text-muted-foreground">
                            {row.action === "create" ? "neu" : "geändert"}
                          </span>
                        </div>
                        {row.action === "update" ? (
                          <div className="text-xs text-muted-foreground">
                            {row.match ? `Erkannt ${MATCH_LABELS[row.match]}. ` : null}
                            {row.changes.join(" · ")}
                          </div>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </div>
              </>
            ) : (
              <p className="text-[13px] text-muted-foreground">Die Datei enthält keine Änderungen.</p>
            )}
          </div>
        ) : null}

        <DialogFooter>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => {
              reset();
              onOpenChange(false);
            }}
          >
            Abbrechen
          </Button>
          <Button disabled={busy || !report || hasErrors || changes === 0} onClick={write}>
            {report && !hasErrors && changes > 0 ? `${changes} Lernende importieren` : "Importieren"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg py-2 ring-1 ring-foreground/10">
      <div className="font-mono text-lg tabular-nums">{value}</div>
      <div className="text-xs text-muted-foreground">{label}</div>
    </div>
  );
}
