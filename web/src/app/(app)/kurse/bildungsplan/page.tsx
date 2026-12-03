import { redirect } from "next/navigation";
import type { SearchParams } from "@/lib/list-params";

/** Old address of the Bildungsplans: now a Kataloge tab. Filters in the query are kept. */
export default async function OldBildungsplanPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    for (const item of Array.isArray(value) ? value : value === undefined ? [] : [value]) query.append(key, item);
  }
  const suffix = query.toString();
  redirect(`/kataloge/bildungsplan${suffix ? `?${suffix}` : ""}`);
}
