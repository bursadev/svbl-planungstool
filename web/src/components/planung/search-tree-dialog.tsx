"use client";

import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ApiError } from "@/lib/api";
import {
  getSearchTree,
  type RunCourse,
  type SearchLevel,
  type SearchResult,
  type SearchTreeNode,
} from "@/lib/api/planning-runs";
import { cn } from "@/lib/utils";
import { courseSubject } from "./format";

const LEVELS: { level: SearchLevel; title: string; weight: (r: SearchResult) => number }[] = [
  { level: "slot", title: "Termin", weight: (r) => r.config.levels.slot },
  { level: "room", title: "Raum", weight: (r) => r.config.levels.room },
  { level: "instructor", title: "Ausbilder", weight: (r) => r.config.levels.instructor },
];

const STATE_LABELS: Record<SearchTreeNode["state"], string> = {
  best: "gewählt",
  beam: "weiterverfolgt",
  dropped: "verworfen",
  pruned: "harte Regel",
};

function NodeCard({ node, selected, onSelect }: { node: SearchTreeNode; selected: boolean; onSelect?: () => void }) {
  const pruned = node.state === "pruned";
  const followed = node.state === "best" || node.state === "beam";
  return (
    <button
      type="button"
      disabled={!onSelect || !followed}
      onClick={onSelect}
      aria-pressed={onSelect && followed ? selected : undefined}
      className={cn(
        "w-full rounded-lg border px-2.5 py-2 text-left text-xs transition-colors",
        node.state === "best" && "border-ok/50 bg-ok-soft",
        node.state === "beam" && "border-accent/40 bg-card",
        node.state === "dropped" && "border-border bg-card text-muted-foreground",
        pruned && "border-dashed border-bad/40 bg-bad-soft",
        selected && "ring-2 ring-accent/50",
        onSelect && followed && "cursor-pointer hover:border-accent",
      )}
    >
      <div className="flex items-baseline gap-2">
        <span className="min-w-0 truncate font-medium text-foreground">{node.title}</span>
        <span className="ms-auto shrink-0 font-mono tabular-nums">
          {node.score === null ? "✕" : node.score}
          {node.total === null ? "" : ` → ${node.total}`}
        </span>
      </div>
      <div className="mt-0.5 flex items-baseline gap-2">
        <span className="min-w-0 truncate">{pruned ? node.reason : node.subtitle}</span>
        <span className={cn("ms-auto shrink-0", node.state === "best" && "text-ok", pruned && "text-bad")}>
          {STATE_LABELS[node.state]}
        </span>
      </div>
      {node.parts.length ? (
        <ul className="mt-1.5 flex flex-col gap-0.5 border-t border-border/60 pt-1.5 text-[11px] text-muted-foreground">
          {node.parts
            .filter((p) => p.weight > 0)
            .map((p) => (
              <li key={p.key} className="flex gap-2">
                <span className="min-w-0 truncate" title={p.text}>
                  {p.label}: {p.text}
                </span>
                <span className="ms-auto shrink-0 font-mono tabular-nums">
                  {p.weight} × {p.value}
                </span>
              </li>
            ))}
        </ul>
      ) : null}
    </button>
  );
}

function Tree({ result }: { result: SearchResult }) {
  const byParent = (parentId: string | null, level: SearchLevel) =>
    result.tree.filter((n) => n.level === level && n.parentId === parentId);
  const slots = byParent(null, "slot");
  const bestOf = (nodes: SearchTreeNode[]) => nodes.find((n) => n.state === "best") ?? nodes.find((n) => n.state === "beam");
  const [slotId, setSlotId] = useState<string | null>(bestOf(slots)?.id ?? null);
  const rooms = slotId ? byParent(slotId, "room") : [];
  const [roomId, setRoomId] = useState<string | null>(bestOf(rooms)?.id ?? null);
  const activeRoom = rooms.some((r) => r.id === roomId) ? roomId : (bestOf(rooms)?.id ?? null);
  const instructors = activeRoom ? byParent(activeRoom, "instructor") : [];
  const columns = [
    { ...LEVELS[0], nodes: slots, selected: slotId, select: (id: string) => setSlotId(id) },
    { ...LEVELS[1], nodes: rooms, selected: activeRoom, select: (id: string) => setRoomId(id) },
    { ...LEVELS[2], nodes: instructors, selected: null, select: undefined },
  ];
  return (
    <div className="flex min-h-0 flex-col gap-3">
      <div className="rounded-lg bg-muted px-3 py-2 text-[13px]">
        {result.best ? (
          <>
            <span className="font-semibold">Gesamtscore {result.best.total}</span>
            <span className="text-muted-foreground">
              {" "}
              = {result.config.levels.slot} × Termin {result.best.scores.slot} + {result.config.levels.room} × Raum{" "}
              {result.best.scores.room} + {result.config.levels.instructor} × Ausbilder{" "}
              {result.best.scores.instructor ?? "–"} · Strahlbreite k = {result.config.beamWidth}
            </span>
            {result.best.warnings.length ? <div className="text-warn">{result.best.warnings.join(" · ")}</div> : null}
          </>
        ) : (
          <span className="text-bad">Kein Pfad: {result.issue}</span>
        )}
      </div>
      <div className="grid min-h-0 gap-3 md:grid-cols-3">
        {columns.map((column) => (
          <div key={column.level} className="flex min-h-0 flex-col gap-1.5">
            <div className="text-label text-muted-foreground">
              {column.title} · Gewicht {column.weight(result)}
            </div>
            <div className="flex max-h-[52vh] flex-col gap-1.5 overflow-y-auto pe-1">
              {column.nodes.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border px-2.5 py-3 text-xs text-muted-foreground">
                  {column.level === "slot" ? "Kein Termin im Zeitfenster." : "Kein Zweig auf dieser Ebene."}
                </div>
              ) : (
                column.nodes.map((node) => (
                  <NodeCard
                    key={node.id}
                    node={node}
                    selected={column.selected === node.id}
                    onSelect={column.select ? () => column.select(node.id) : undefined}
                  />
                ))
              )}
            </div>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        Score = Σ Gewicht × Kriterium (0–100). Harte Regeln geben keine Punkte, sie schneiden den Zweig ab. Pro Ebene
        werden die besten k Zweige weiterverfolgt; ein Termin oder Raum anklicken zeigt seine Fortsetzung.
      </p>
    </div>
  );
}

/** «Suchbaum»: how the search placed one draft course – scored, dropped and cut branches per level. */
export function SearchTreeDialog({ runId, course, onClose }: { runId: string; course: RunCourse | null; onClose: () => void }) {
  const [state, setState] = useState<{ id: string; result: SearchResult | null; error: string | null } | null>(null);
  const courseId = course?.id ?? null;

  useEffect(() => {
    if (!courseId) return;
    let cancelled = false;
    getSearchTree(runId, courseId)
      .then((result) => !cancelled && setState({ id: courseId, result, error: null }))
      .catch((error: unknown) => {
        if (cancelled) return;
        setState({
          id: courseId,
          result: null,
          error: error instanceof ApiError ? error.message : "Der Suchbaum konnte nicht geladen werden.",
        });
      });
    return () => {
      cancelled = true;
    };
  }, [runId, courseId]);

  const current = state && state.id === courseId ? state : null;
  return (
    <Dialog open={course !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-5xl">
        <DialogHeader>
          <div className="text-label text-muted-foreground">Suchbaum</div>
          <DialogTitle className="text-base">{course ? courseSubject(course) : ""}</DialogTitle>
          <DialogDescription>
            Neu gerechnet gegen den aktuellen Plan, ohne die eigene Buchung dieses Kurses.
          </DialogDescription>
        </DialogHeader>
        {current?.result ? (
          <Tree key={current.id} result={current.result} />
        ) : (
          <div className="rounded-lg bg-muted px-4 py-8 text-center text-[13px] text-muted-foreground" role={current?.error ? "alert" : undefined}>
            {current?.error ?? "Der Suchbaum wird berechnet …"}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
