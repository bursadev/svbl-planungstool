"use client";

import { UrlSelect } from "./url-select";

type ArchiveLabels = { active: string; archived: string; all: string };

const DEFAULT_LABELS: ArchiveLabels = {
  active: "Aktive",
  archived: "Archivierte",
  all: "Aktive und archivierte",
};

type ArchiveFilterProps = {
  className?: string;
  /** Accessible name; «Status» where the scope is a status rather than an archive flag (Lernende). */
  label?: string;
  /** Wording of the three scopes where «archiviert» is the wrong word. */
  labels?: ArchiveLabels;
};

/** Scope filter of every Stammdaten list: `?archiv=archiviert|alle`; archived rows are hidden by default. */
export function ArchiveFilter({ className = "w-52", label = "Archiv", labels = DEFAULT_LABELS }: ArchiveFilterProps) {
  const options = [
    { value: "aktiv", label: labels.active },
    { value: "archiviert", label: labels.archived },
    { value: "alle", label: labels.all },
  ];
  return <UrlSelect param="archiv" label={label} options={options} defaultValue="aktiv" className={className} />;
}
