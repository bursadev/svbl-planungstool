"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError } from "@/lib/api";
import { getScoring, updateScoring, type ScoringConfig, type ScoringView } from "@/lib/api/planning-runs";

type Group = "levels" | "slot" | "room";

const LEVEL_LABELS: Record<string, string> = { slot: "Termin", room: "Raum", instructor: "Ausbilder" };

function Field({
  id,
  label,
  value,
  onChange,
  step = 0.1,
  max = 10,
  hint,
}: {
  id: string;
  label: string;
  value: number;
  onChange: (value: number) => void;
  step?: number;
  max?: number;
  hint?: string;
}) {
  return (
    <div className="flex items-center gap-3">
      <Label htmlFor={id} className="min-w-0 flex-1 text-[13px] font-normal">
        {label}
        {hint ? <span className="block text-xs text-muted-foreground">{hint}</span> : null}
      </Label>
      <Input
        id={id}
        type="number"
        inputMode="decimal"
        min={0}
        max={max}
        step={step}
        value={Number.isFinite(value) ? value : 0}
        onChange={(event) => onChange(event.target.valueAsNumber)}
        className="h-8 w-20 text-right font-mono tabular-nums"
      />
    </div>
  );
}

/**
 * «Gewichte»: the weights of the scoring function, the beam width and the size reserve. They are
 * stored for all runs; a change takes effect the next time a step is calculated.
 */
export function ScoringDialog({ open, onOpenChange, onSaved }: { open: boolean; onOpenChange: (open: boolean) => void; onSaved?: () => void }) {
  const [view, setView] = useState<ScoringView | null>(null);
  const [config, setConfig] = useState<ScoringConfig | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    getScoring()
      .then((loaded) => {
        if (cancelled) return;
        setView(loaded);
        setConfig(loaded.config);
        setError(null);
      })
      .catch((err: unknown) => !cancelled && setError(err instanceof ApiError ? err.message : "Die Gewichte konnten nicht geladen werden."));
    return () => {
      cancelled = true;
    };
  }, [open]);

  function setWeight(group: Group, key: string, value: number) {
    setConfig((current) => (current ? { ...current, [group]: { ...current[group], [key]: value } } : current));
  }

  async function save() {
    if (!config) return;
    setBusy(true);
    try {
      await updateScoring(config);
      toast.success("Gewichte gespeichert – sie gelten ab der nächsten Berechnung");
      onOpenChange(false);
      onSaved?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Die Gewichte konnten nicht gespeichert werden.");
    } finally {
      setBusy(false);
    }
  }

  const groups: { group: Group; title: string; hint: string; label: (key: string) => string }[] = [
    { group: "levels", title: "Gesamtscore", hint: "Anteil der Ebenen am Pfad", label: (key) => LEVEL_LABELS[key] ?? key },
    { group: "slot", title: "Termin", hint: "Kriterien eines Termins", label: (key) => view?.labels[key] ?? key },
    { group: "room", title: "Raum", hint: "Kriterien eines Raums", label: (key) => view?.labels[key] ?? key },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>Gewichte der Planung</DialogTitle>
          <DialogDescription>
            Score = Σ Gewicht × Kriterium (0–100). Die Gewichte werden pro Ebene normiert; 0 schaltet ein Kriterium aus.
          </DialogDescription>
        </DialogHeader>
        {config ? (
          <div className="flex max-h-[60vh] flex-col gap-4 overflow-y-auto pe-1">
            <div className="flex flex-col gap-2">
              <Field
                id="scoring-beam"
                label="Strahlbreite k"
                hint="Zweige, die pro Ebene weiterverfolgt werden (1 = gierig, max. 8)"
                value={config.beamWidth}
                step={1}
                max={8}
                onChange={(value) => setConfig({ ...config, beamWidth: value })}
              />
              <Field
                id="scoring-buffer"
                label="Reserve in %"
                hint="Plätze zusätzlich zu den Lernenden, wenn die Kurszahl berechnet wird (Schritt 2)"
                value={config.bufferPercent}
                step={5}
                max={50}
                onChange={(value) => setConfig({ ...config, bufferPercent: value })}
              />
            </div>
            {groups.map(({ group, title, hint, label }) => (
              <fieldset key={group} className="flex flex-col gap-2 border-t border-border pt-3">
                <legend className="sr-only">{title}</legend>
                <div className="text-label text-muted-foreground">
                  {title} · {hint}
                </div>
                {Object.entries(config[group]).map(([key, value]) => (
                  <Field
                    key={key}
                    id={`scoring-${group}-${key}`}
                    label={label(key)}
                    value={value}
                    onChange={(next) => setWeight(group, key, next)}
                  />
                ))}
              </fieldset>
            ))}
          </div>
        ) : (
          <div className="rounded-lg bg-muted px-4 py-6 text-center text-[13px] text-muted-foreground">Gewichte werden geladen …</div>
        )}
        {error ? (
          <div role="alert" className="rounded-lg bg-warn-soft px-3 py-2 text-xs">
            {error}
          </div>
        ) : null}
        <DialogFooter className="sm:justify-between">
          <Button type="button" variant="outline" disabled={!view} onClick={() => view && setConfig(view.defaults)}>
            Standardwerte
          </Button>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Abbrechen
            </Button>
            <Button type="button" disabled={busy || !config} onClick={save}>
              Speichern
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
