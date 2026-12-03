import type { ReactNode } from "react";
import { PageHeader } from "@/components/shell/page-header";

/**
 * Frame of «Kurse»: the Durchführungen. Kurstypen and Bildungsplan moved to the Kataloge; their
 * old addresses redirect there.
 */
export default function KurseLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <PageHeader title="Kurse" />
      {children}
    </>
  );
}
