import type { Metadata } from "next";
import { QualificationsPanel } from "@/components/kataloge/qualifications-panel";
import { listQualificationsPage } from "@/lib/api/qualifications";
import { serverApiFetch } from "@/lib/api/server";
import { first, hasFilters, type SearchParams } from "@/lib/list-params";

export const metadata: Metadata = { title: "Qualifikationen" };

/** `/kataloge/qualifikationen`: the Qualifikationen, searched on the server (`?q=`); not paged. */
export default async function QualifikationenPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const filters = { q: first(params.q) };
  const qualifications = await listQualificationsPage(filters, serverApiFetch);
  return <QualificationsPanel qualifications={qualifications.items} filters={filters} filtered={hasFilters(params)} />;
}
