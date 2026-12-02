import type { ReactNode } from "react";
import { HeaderDate } from "./header-date";

type PageHeaderProps = {
  title: string;
  /** Buttons for the page, rendered at the right edge. */
  actions?: ReactNode;
  /** Shows today's date and ISO week next to the title: only for pages about «now» (Dashboard, Zeitplan). */
  today?: boolean;
};

/** Title row every app page renders first: title, optionally today's date, actions on the right. */
export function PageHeader({ title, actions, today = false }: PageHeaderProps) {
  return (
    <header className="flex min-h-8 flex-wrap items-center gap-3">
      <h1 className="text-lg font-semibold tracking-[-0.01em]">{title}</h1>
      {today ? <HeaderDate /> : null}
      {actions ? <div className="ms-auto flex items-center gap-2">{actions}</div> : null}
    </header>
  );
}
