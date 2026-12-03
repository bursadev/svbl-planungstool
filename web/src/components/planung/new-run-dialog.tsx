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
import { currentSchoolYearStart, formatDate } from "@/lib/format";
import { formatPeriod, schoolYearPeriods } from "./labels";

/** «Neuen Planungslauf starten»: one run per school year (1.8.–31.7.); warns when the year already has a run. */
export function NewRunDialog({ existing }: { existing: Pick<PlanningRun, "label" | "periodStartsOn" | "periodEndsOn" | "status">[] }) {
  const router = useRouter();
  const years = useMemo(() => schoolYearPeriods(currentSchoolYearStart(), 3), []);
  const taken = (y: (typeof years)[number]) =>
    existing.find((run) => run.status !== "discarded" && run.periodStartsOn === y.periodStartsOn && run.periodEndsOn === y.periodEndsOn);
  const [open, setOpen] = useState(false);
  // The next school year is what gets planned; the current one only if it has no run yet.
  const [choice, setChoice] = useState(() => (years.slice(1).find((y) => !taken(y)) ?? years[1]).periodStartsOn);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const period = years.find((y) => y.periodStartsOn === choice) ?? years[1];
  const duplicate = taken(period);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const run = await createPlanningRun({ schoolYear: Number(period.periodStartsOn.slice(0, 4)) });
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
          <DialogDescription>
            Ein Lauf plant ein Schuljahr in fünf Schritten: Klassen der Berufsschulen, Bedarf, Termine und Räume,
            Ausbilder, Übernahme.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-2">
            <Label htmlFor="run-period">Schuljahr</Label>
            <Select value={choice} onValueChange={setChoice}>
              <SelectTrigger id="run-period" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {years.map((y) => (
                  <SelectItem key={y.periodStartsOn} value={y.periodStartsOn}>
                    {y.label} · {formatPeriod(y.periodStartsOn, y.periodEndsOn)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div
            className={cn("rounded-lg px-3 py-2 text-xs", duplicate || error ? "bg-warn-soft text-foreground" : "bg-muted text-muted-foreground")}
            role={error ? "alert" : undefined}
          >
            {error
              ? error
              : duplicate
                ? `Für ${period.label} existiert bereits der Lauf «${duplicate.label}» – er wird nicht überschrieben.`
                : `Zeitraum ${formatDate(period.periodStartsOn)} – ${formatDate(period.periodEndsOn)}. Zuerst prüfen Sie, ob alle Berufsschulen ihre Klassen geliefert haben; jedes Modul wird in seinem Semester geplant.`}
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>
            Abbrechen
          </Button>
          <Button type="button" disabled={busy || Boolean(duplicate)} onClick={submit}>
            Planungslauf anlegen
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
