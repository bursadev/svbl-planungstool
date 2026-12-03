import type { ReactNode } from "react";
import { RouteTabs } from "@/components/shell/route-tabs";
import { PageHeader } from "@/components/shell/page-header";

const TABS = [
  { label: "Kurstypen", href: "/kataloge/kurstypen" },
  { label: "Bildungsplan", href: "/kataloge/bildungsplan" },
  { label: "Qualifikationen", href: "/kataloge/qualifikationen" },
  { label: "Gerätetypen", href: "/kataloge/geraetetypen" },
];

/**
 * Frame of the Kataloge hub: the master data that planning reads and that rarely changes. Each
 * tab is its own route, so its search, filters and paging stay in its own URL.
 */
export default function KatalogeLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <PageHeader title="Kataloge" />
      <RouteTabs label="Kataloge" tabs={TABS} />
      {children}
    </>
  );
}
