import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronRightIcon } from "lucide-react";
import { HeaderDate } from "./header-date";

type PageHeaderProps = {
  title: string;
  /** Buttons for the page, rendered at the right edge. */
  actions?: ReactNode;
  /** Shows today's date and ISO week next to the title: only for pages about «now» (Dashboard, Zeitplan). */
  today?: boolean;
  /** The parent list of a detail page, shown as a breadcrumb in front of the title. */
  back?: { href: string; label: string };
};

/**
 * Title row every app page renders first: an optional breadcrumb to the parent list, the title,
 * optionally today's date, actions on the right. Detail pages pass `back` instead of building
 * their own back link.
 */
export function PageHeader({ title, actions, today = false, back }: PageHeaderProps) {
  return (
    <header className="flex min-h-8 flex-wrap items-center gap-x-3 gap-y-1">
      <div className="flex min-w-0 items-center gap-1.5">
        {back ? (
          <>
            <Link
              href={back.href}
              className="shrink-0 text-lg text-muted-foreground transition-colors hover:text-foreground"
            >
              {back.label}
            </Link>
            <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          </>
        ) : null}
        <h1 className="truncate text-lg font-semibold tracking-[-0.01em]">{title}</h1>
      </div>
      {today ? <HeaderDate /> : null}
      {actions ? <div className="ms-auto flex items-center gap-2">{actions}</div> : null}
    </header>
  );
}
