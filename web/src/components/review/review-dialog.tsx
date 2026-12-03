"use client";

import { useEffect, useState } from "react";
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
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api";
import { getReview, setReview, type ReviewableType, type ReviewDetail, type ReviewStatus } from "@/lib/api/reviews";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

const OPTIONS: { value: ReviewStatus; label: string; hint: string }[] = [
  { value: "unreviewed", label: "Ungeprüft", hint: "Noch niemand hat die Daten kontrolliert." },
  { value: "ok", label: "Geprüft", hint: "Die Daten stimmen." },
  { value: "flagged", label: "Markiert", hint: "Etwas muss geprüft oder korrigiert werden; Notiz nötig." },
];

type ReviewDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  type: ReviewableType;
  id: string;
  label: string;
};

/** «Prüfung»: the same dialog for every Stammdaten row; loads the current state on opening. */
export function ReviewDialog({ open, onOpenChange, type, id, label }: ReviewDialogProps) {
  const router = useRouter();
  const [detail, setDetail] = useState<ReviewDetail | null>(null);
  const [status, setStatus] = useState<ReviewStatus>("unreviewed");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    getReview(type, id)
      .then((loaded) => {
        if (cancelled) return;
        setDetail(loaded);
        setStatus(loaded.status);
        setNote(loaded.note ?? "");
        setError(null);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Die Prüfung konnte nicht geladen werden.");
      });
    return () => {
      cancelled = true;
    };
  }, [open, type, id]);

  const noteMissing = status === "flagged" && note.trim() === "";

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await setReview(type, id, { status, note: note.trim() || null });
      toast.success("Prüfung gespeichert");
      onOpenChange(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Die Prüfung konnte nicht gespeichert werden.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!busy) onOpenChange(next);
        if (!next) setDetail(null);
      }}
    >
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>Prüfung</DialogTitle>
          <DialogDescription className="truncate">{label}</DialogDescription>
        </DialogHeader>

        <fieldset className="flex flex-col gap-2" disabled={!detail || busy}>
          <legend className="sr-only">Status</legend>
          {OPTIONS.map((option) => (
            <label
              key={option.value}
              className={cn(
                "flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2 text-sm",
                status === option.value ? "border-primary bg-accent-soft" : "border-input",
              )}
            >
              <input
                type="radio"
                name="review-status"
                value={option.value}
                checked={status === option.value}
                onChange={() => setStatus(option.value)}
                className="mt-1 accent-primary"
              />
              <span className="flex flex-col">
                <span className="font-medium">{option.label}</span>
                <span className="text-xs text-muted-foreground">{option.hint}</span>
              </span>
            </label>
          ))}
        </fieldset>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="review-note">Notiz</Label>
          <Textarea
            id="review-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            disabled={!detail || busy}
            rows={3}
            placeholder={status === "flagged" ? "Was ist zu prüfen? z. B. «Kapazität 16, nicht 24»" : "optional"}
            aria-invalid={noteMissing || undefined}
          />
        </div>

        <p className="text-xs text-muted-foreground" aria-live="polite">
          {error
            ? error
            : !detail
              ? "Wird geladen…"
              : detail.changedAt
                ? `Zuletzt geändert ${formatDateTime(detail.changedAt)}${detail.changedBy ? ` von ${detail.changedBy.name}` : " (System)"}.`
                : "Noch nie geprüft – seit dem Import unverändert."}
        </p>

        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>
            Abbrechen
          </Button>
          <Button type="button" disabled={!detail || busy || noteMissing} onClick={save}>
            Speichern
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
