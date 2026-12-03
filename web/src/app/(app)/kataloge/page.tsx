import { redirect } from "next/navigation";
import { first, type SearchParams } from "@/lib/list-params";

/** `/kataloge` opens the Kurstypen; the old `?tab=` links land on their tab, with the search. */
export default async function KatalogePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const tab = first(params.tab);
  const target = tab === "qualifikationen" || tab === "geraetetypen" ? tab : "kurstypen";
  const q = first(params.q);
  redirect(`/kataloge/${target}${q ? `?q=${encodeURIComponent(q)}` : ""}`);
}
