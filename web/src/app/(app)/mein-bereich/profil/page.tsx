import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/page-header";
import { PlaceholderCard } from "@/components/shell/placeholder-card";

export const metadata: Metadata = { title: "Profil & Qualifikationen" };

export default function ProfilPage() {
  return (
    <>
      <PageHeader title="Profil & Qualifikationen" />
      <PlaceholderCard>Kommt mit dem Ausbilder-Bereich.</PlaceholderCard>
    </>
  );
}
