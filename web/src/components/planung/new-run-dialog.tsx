"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ApiError } from "@/lib/api";
import { createPlanningRun, type PlanningRun } from "@/lib/api/planning-runs";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { Input } from "@/components/ui/input";
import { currentSchoolYearStart, formatDate } from "@/lib/format";
import { formatPeriod, rollingPeriod, schoolYearPeriods } from "./labels";

/** Select value of «12 Monate ab Datum»; the school years use their start date as value. */
const ROLLING = "rolling";

/** «Neuen Planungslauf starten»: a school year or 12 months from a start date; warns when the period already has a run. */
export function NewRunDialog({ existing }: { existing: Pick<PlanningRun, "label" | "periodStartsOn" | "periodEndsOn" | "status">[] }) {
  const router = useRouter();
  const years = useMemo(() => schoolYearPeriods(currentSchoolYearStart(), 3), []);
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState(ROLLING);
  const [startsOn, setStartsOn] = useState(() => format(new Date(), "yyyy-MM-dd"));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const period =
    choice === ROLLING
      ? rollingPeriod(startsOn)
      : (years.find((y) => y.periodStartsOn === choice) ?? years[0]);
  const duplicate = period
    ? existing.find(
        (run) => run.status !== "discarded" && run.periodStartsOn === period.periodStartsOn && run.periodEndsOn === period.periodEndsOn,
      )
    : undefined;

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      if (!period) return;
      const run = await createPlanningRun({ periodStartsOn: period.periodStartsOn, periodEndsOn: period.periodEndsOn });
      toast.success(`Planungslauf «${run.label}» angelegt`);
      setOpen(false);
      router.push(`/planung/${run.id}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Der Planungslauf konnte nicht angelegt werden.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button">Neuen Planungslauf starten</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[460px]">
        <DialogHeader>
          <DialogTitle>Neuen Planungslauf starten</DialogTitle>
          <DialogDescription>Ein Lauf plant ein Jahr: Bedarf aus den Jahrgängen, Kurse in die Zeitfenster, Ausbilder auf die Kurse. Jedes Modul wird in seinem Semester geplant.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-2">
            <Label htmlFor="run-period">Zeitraum</Label>
            <Select value={choice} onValueChange={setChoice}>
              <SelectTrigger id="run-period" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ROLLING}>12 Monate ab Datum</SelectItem>
                {years.map((y) => (
                  <SelectItem key={y.periodStartsOn} value={y.periodStartsOn}>
                    {y.label} · {formatPeriod(y.periodStartsOn, y.periodEndsOn)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {choice === ROLLING ? (
            <div className="grid gap-2">
              <Label htmlFor="run-start">Beginn</Label>
              <Input
                id="run-start"
                type="date"
                value={startsOn}
                onChange={(event) => setStartsOn(event.target.value)}
                className="w-44 font-mono tabular-nums"
              />
            </div>
          ) : null}
          <div
            className={cn("rounded-lg px-3 py-2 text-xs", duplicate || error ? "bg-warn-soft text-foreground" : "bg-muted text-muted-foreground")}
            role={error ? "alert" : undefined}
          >
            {error
              ? error
              : !period
                ? "Bitte ein gültiges Beginndatum wählen."
                : duplicate
                  ? `Für ${formatPeriod(period.periodStartsOn, period.periodEndsOn)} existiert bereits der Lauf «${duplicate.label}» – er wird nicht überschrieben.`
                  : `Zeitraum ${formatDate(period.periodStartsOn)} – ${formatDate(period.periodEndsOn)}. Der Bedarf wird im ersten Schritt aus den Jahrgängen und dem Bildungsplan erzeugt; jedes Modul in seinem Semester (Herbst 1.8.–31.1., Frühling 1.2.–31.7.).`}
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>
            Abbrechen
          </Button>
          <Button type="button" disabled={busy || !period || Boolean(duplicate)} onClick={submit}>
            Planungslauf anlegen
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
