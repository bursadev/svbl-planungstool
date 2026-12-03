import type { Metadata } from "next";
import { UrlTabs } from "@/components/data/url-tabs";
import { DeviceTypesPanel } from "@/components/kataloge/device-types-panel";
import { QualificationsPanel } from "@/components/kataloge/qualifications-panel";
import { PageHeader } from "@/components/shell/page-header";
import { listDeviceTypesPage } from "@/lib/api/device-types";
import { listQualifications, listQualificationsPage } from "@/lib/api/qualifications";
import { serverApiFetch } from "@/lib/api/server";
import { archiveScope, first, hasFilters, type SearchParams } from "@/lib/list-params";

export const metadata: Metadata = { title: "Kataloge" };

function Count({ value }: { value: number }) {
  return <span className="font-mono text-xs text-muted-foreground tabular-nums">{value}</span>;
}

/**
 * `/kataloge`: Qualifikationen and Gerätetypen in URL tabs (`?tab=`), all loaded on the
 * server. The tabs share their filters (`q`, `archiv`): a search filters every tab, and the tab
 * counts show the hits. The lists are small, so they are not paged.
 */
export default async function KatalogePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const filters = { q: first(params.q), archive: archiveScope(params) };
  const filtered = hasFilters(params);

  const [qualifications, deviceTypes, allQualifications] = await Promise.all([
    listQualificationsPage({ q: filters.q }, serverApiFetch),
    listDeviceTypesPage(filters, serverApiFetch),
    // The Gerätetyp dialog picks from every qualification, independent of the filters.
    listQualifications(serverApiFetch),
  ]);

  return (
    <>
      <PageHeader title="Kataloge" />
      <UrlTabs
        tabs={[
          {
            value: "qualifikationen",
            label: (
              <>
                Qualifikationen
                <Count value={qualifications.total} />
              </>
            ),
            content: (
              <QualificationsPanel qualifications={qualifications.items} filters={filters} filtered={filtered} />
            ),
          },
          {
            value: "geraetetypen",
            label: (
              <>
                Gerätetypen
                <Count value={deviceTypes.total} />
              </>
            ),
            content: (
              <DeviceTypesPanel
                types={deviceTypes.items}
                qualifications={allQualifications}
                filters={filters}
                filtered={filtered}
              />
            ),
          },
        ]}
      />
    </>
  );
}
