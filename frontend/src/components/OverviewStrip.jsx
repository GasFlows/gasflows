import KpiCard from "./KpiCard";
import { useApi } from "../useApi";
import { api } from "../api";

export default function OverviewStrip() {
  const { data, loading, error } = useApi(api.overview, []);

  if (loading) return <p className="text-slate-500 text-sm">Loading overview…</p>;
  if (error) return <p className="text-red-400 text-sm">Failed to load overview ({error.message})</p>;
  if (!data) return null;

  const topExporter = data.top_exporters?.[0];
  const topImporter = data.top_importers?.[0];

  return (
    <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
      <KpiCard
        label="Top exporter"
        value={topExporter?.country}
        hint={topExporter ? `${topExporter.volume_bcm.toFixed(1)} bcm (${topExporter.period})` : undefined}
      />
      <KpiCard
        label="Top importer"
        value={topImporter?.country}
        hint={topImporter ? `${topImporter.volume_bcm.toFixed(1)} bcm (${topImporter.period})` : undefined}
      />
      <KpiCard
        label="EU LNG inventory"
        value={data.eu_lng_storage?.total_inventory_gwh?.toLocaleString()}
        unit="GWh"
        hint={data.eu_lng_storage?.as_of ? `as of ${data.eu_lng_storage.as_of}` : "needs GIE_API_KEY"}
      />
      <KpiCard
        label="Operating liquefaction"
        value={data.liquefaction_capacity?.operating_mtpa}
        unit="Mtpa"
        hint={`+${data.liquefaction_capacity?.under_construction_mtpa ?? "—"} Mtpa under construction`}
      />
      <KpiCard
        label="Freight tightness"
        value={data.freight_tightness?.tightness_index}
        hint={data.freight_tightness ? `as of ${data.freight_tightness.period} (100 = window baseline)` : undefined}
      />
    </div>
  );
}
