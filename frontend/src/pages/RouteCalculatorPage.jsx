import { useEffect, useMemo, useState } from "react";
import { useApi } from "../useApi";
import { api } from "../api";
import Panel from "../components/Panel";
import RouteCalculatorMap from "../components/RouteCalculatorMap";

function fmtUsd(v) {
  if (v == null) return "—";
  return v < 0
    ? `-$${Math.abs(v).toLocaleString()}`
    : `$${v.toLocaleString()}`;
}

function fmtUsdPerMmbtu(v) {
  if (v == null) return "—";
  return `${v < 0 ? "-" : ""}$${Math.abs(v).toFixed(3)}`;
}

function Field({ label, children, hint }) {
  return (
    <label className="flex flex-col gap-1 text-xs text-slate-400">
      <span className="uppercase tracking-wide font-medium">{label}</span>
      {children}
      {hint && <span className="text-[10px] text-slate-500 normal-case">{hint}</span>}
    </label>
  );
}

const inputClass =
  "bg-slate-950/60 border border-slate-800 rounded-md text-sm px-2 py-1.5 text-slate-200 focus:outline-none focus:border-sky-600";

export default function RouteCalculatorPage() {
  const portsQuery = useApi(api.mapPortsOverview, []);
  const optionsQuery = useApi(api.routeCalculatorOptions, []);

  const exportPorts = useMemo(
    () =>
      (portsQuery.data?.terminals ?? [])
        .filter((t) => t.facility_type === "liquefaction" && t.latitude != null && t.longitude != null)
        .sort((a, b) => a.country.localeCompare(b.country) || a.terminal_name.localeCompare(b.terminal_name)),
    [portsQuery.data]
  );
  const importPorts = useMemo(
    () =>
      (portsQuery.data?.terminals ?? [])
        .filter((t) => t.facility_type === "regasification" && t.latitude != null && t.longitude != null)
        .sort((a, b) => a.country.localeCompare(b.country) || a.terminal_name.localeCompare(b.terminal_name)),
    [portsQuery.data]
  );

  const [originTerminal, setOriginTerminal] = useState("");
  const [destTerminal, setDestTerminal] = useState("");
  const [vesselSize, setVesselSize] = useState("");
  const [propulsion, setPropulsion] = useState("");
  const [ageYears, setAgeYears] = useState(10);
  const [charterRate, setCharterRate] = useState(60000);
  const [fuelCost, setFuelCost] = useState(650);
  const [portFees, setPortFees] = useState(100000);
  const [speed, setSpeed] = useState(19.5);
  const [weatherOverride, setWeatherOverride] = useState("");

  const [result, setResult] = useState(null);
  const [calcLoading, setCalcLoading] = useState(false);
  const [calcError, setCalcError] = useState(null);

  // Seed the form once each dataset first loads, without stomping on
  // whatever the user has already changed on a later re-render.
  useEffect(() => {
    if (!originTerminal && exportPorts.length) setOriginTerminal(exportPorts[0].terminal_name);
  }, [exportPorts, originTerminal]);
  useEffect(() => {
    if (!destTerminal && importPorts.length) setDestTerminal(importPorts[0].terminal_name);
  }, [importPorts, destTerminal]);
  useEffect(() => {
    const d = optionsQuery.data?.defaults;
    if (!d) return;
    setVesselSize((v) => v || d.vessel_size);
    setPropulsion((v) => v || d.propulsion);
    setAgeYears((v) => (v === 10 ? d.vessel_age_years : v));
    setCharterRate((v) => (v === 60000 ? d.charter_rate_usd_per_day : v));
    setFuelCost((v) => (v === 650 ? d.fuel_cost_usd_per_tonne : v));
    setPortFees((v) => (v === 100000 ? d.port_fees_usd : v));
    setSpeed((v) => (v === 19.5 ? d.speed_knots : v));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [optionsQuery.data]);

  const canCalculate = originTerminal && destTerminal && vesselSize && propulsion;

  async function handleCalculate() {
    if (!canCalculate) return;
    setCalcLoading(true);
    setCalcError(null);
    try {
      const params = {
        origin_terminal: originTerminal,
        destination_terminal: destTerminal,
        vessel_size: vesselSize,
        propulsion,
        vessel_age_years: String(ageYears),
        charter_rate_usd_per_day: String(charterRate),
        fuel_cost_usd_per_tonne: String(fuelCost),
        port_fees_usd: String(portFees),
        speed_knots: String(speed),
      };
      if (weatherOverride !== "") params.weather_derate_pct = String(weatherOverride);
      const data = await api.routeCalculatorCompute(params);
      setResult(data);
    } catch (err) {
      setCalcError(err);
      setResult(null);
    } finally {
      setCalcLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-xl font-bold tracking-tight">Route Profitability Calculator</h1>
        <p className="text-sm text-slate-500">
          Pick any two of this app's LNG terminals, a vessel and your own cost assumptions, and get a full voyage
          cost breakdown - routed around the same real chokepoints (Panama, Hormuz, Suez, Gibraltar) as the
          rest of this app, not a straight line through the map.
        </p>
      </header>

      <Panel title="Route & Vessel">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          <Field label="Export port">
            <select className={inputClass} value={originTerminal} onChange={(e) => setOriginTerminal(e.target.value)}>
              {exportPorts.map((t) => (
                <option key={t.terminal_name} value={t.terminal_name}>
                  {t.terminal_name} ({t.country})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Import port">
            <select className={inputClass} value={destTerminal} onChange={(e) => setDestTerminal(e.target.value)}>
              {importPorts.map((t) => (
                <option key={t.terminal_name} value={t.terminal_name}>
                  {t.terminal_name} ({t.country})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Vessel size">
            <select className={inputClass} value={vesselSize} onChange={(e) => setVesselSize(e.target.value)}>
              {(optionsQuery.data?.vessel_sizes ?? []).map((v) => (
                <option key={v.key} value={v.key}>
                  {v.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Propulsion">
            <select className={inputClass} value={propulsion} onChange={(e) => setPropulsion(e.target.value)}>
              {(optionsQuery.data?.propulsion_types ?? []).map((v) => (
                <option key={v.key} value={v.key}>
                  {v.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Vessel age" hint="years">
            <input
              type="number"
              min="0"
              max="60"
              step="1"
              className={inputClass}
              value={ageYears}
              onChange={(e) => setAgeYears(Number(e.target.value))}
            />
          </Field>
          <Field label="Charter rate" hint="$/day">
            <input
              type="number"
              min="0"
              step="1000"
              className={inputClass}
              value={charterRate}
              onChange={(e) => setCharterRate(Number(e.target.value))}
            />
          </Field>
          <Field label="Fuel cost" hint="$/tonne, VLSFO-equivalent">
            <input
              type="number"
              min="0"
              step="10"
              className={inputClass}
              value={fuelCost}
              onChange={(e) => setFuelCost(Number(e.target.value))}
            />
          </Field>
          <Field label="Port fees" hint="$, both calls combined">
            <input
              type="number"
              min="0"
              step="1000"
              className={inputClass}
              value={portFees}
              onChange={(e) => setPortFees(Number(e.target.value))}
            />
          </Field>
          <Field label="Speed" hint="knots, nominal (before weather)">
            <input
              type="number"
              min="1"
              max="25"
              step="0.5"
              className={inputClass}
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
            />
          </Field>
          <Field label="Weather/sea margin" hint="% speed loss - blank = auto by latitude">
            <input
              type="number"
              min="0"
              max="30"
              step="0.5"
              placeholder="auto"
              className={inputClass}
              value={weatherOverride}
              onChange={(e) => setWeatherOverride(e.target.value)}
            />
          </Field>
        </div>
        <button
          onClick={handleCalculate}
          disabled={!canCalculate || calcLoading}
          className="mt-4 px-4 py-2 rounded-md text-sm font-medium bg-sky-500/20 text-sky-300 hover:bg-sky-500/30 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          {calcLoading ? "Calculating…" : "Calculate"}
        </button>
        {calcError && <p className="text-red-400 text-xs mt-2">Failed to calculate ({calcError.message})</p>}
      </Panel>

      {result && (
        <>
          <Panel
            title="Route"
            source={`${result.route.distance_nm.toLocaleString()} nm · ${result.route.round_trip_days} days round trip`}
          >
            <RouteCalculatorMap
              waypoints={result.route.waypoints}
              path={result.route.path}
              origin={result.origin}
              destination={result.destination}
            />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-3 text-xs">
              <div>
                <div className="text-slate-500 uppercase tracking-wide">Canal(s)</div>
                <div className="text-slate-200">
                  {result.route.canals_used.length ? result.route.canals_used.join(", ") : "none"}
                </div>
              </div>
              <div>
                <div className="text-slate-500 uppercase tracking-wide">Weather allowance</div>
                <div className="text-slate-200">{result.route.weather_derate_pct}% speed loss</div>
              </div>
              <div>
                <div className="text-slate-500 uppercase tracking-wide">Effective speed</div>
                <div className="text-slate-200">{result.route.effective_speed_knots} kn</div>
              </div>
              <div>
                <div className="text-slate-500 uppercase tracking-wide">One-way transit</div>
                <div className="text-slate-200">{result.route.one_way_days} days</div>
              </div>
            </div>
          </Panel>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Panel title="Cost breakdown" source={`${result.vessel.size_label} · ${result.vessel.propulsion_label}`}>
              <table className="w-full text-sm">
                <tbody>
                  <tr className="border-b border-slate-800/60">
                    <td className="py-1.5 text-slate-400">Charter hire ({result.route.round_trip_days}d × {fmtUsd(result.costs.charter_rate_usd_per_day)}/day)</td>
                    <td className="py-1.5 text-right text-slate-200">{fmtUsd(result.costs.charter_cost_usd)}</td>
                  </tr>
                  <tr className="border-b border-slate-800/60">
                    <td className="py-1.5 text-slate-400">
                      Fuel ({result.costs.fuel_consumed_tonnes.toLocaleString()} t × {fmtUsd(result.costs.fuel_cost_usd_per_tonne)}/t)
                    </td>
                    <td className="py-1.5 text-right text-slate-200">{fmtUsd(result.costs.fuel_cost_usd)}</td>
                  </tr>
                  {result.costs.canal_toll_usd > 0 && (
                    <tr className="border-b border-slate-800/60">
                      <td className="py-1.5 text-slate-400">Canal toll(s) ({result.route.canals_used.join(", ")})</td>
                      <td className="py-1.5 text-right text-slate-200">{fmtUsd(result.costs.canal_toll_usd)}</td>
                    </tr>
                  )}
                  <tr className="border-b border-slate-800/60">
                    <td className="py-1.5 text-slate-400">Port fees</td>
                    <td className="py-1.5 text-right text-slate-200">{fmtUsd(result.costs.port_fees_usd)}</td>
                  </tr>
                  <tr className="border-b border-slate-800/60">
                    <td className="py-1.5 text-slate-400">
                      Boil-off ({result.costs.boiloff_rate_pct_per_day}%/day, net of fuel it displaces)
                    </td>
                    <td className="py-1.5 text-right text-slate-200">
                      {result.costs.net_boiloff_cost_usd == null ? "—" : fmtUsd(result.costs.net_boiloff_cost_usd)}
                    </td>
                  </tr>
                  <tr className="border-t border-slate-700 font-semibold">
                    <td className="py-2 text-slate-300">Total shipping cost</td>
                    <td className="py-2 text-right text-slate-100">{fmtUsd(result.costs.total_shipping_cost_usd)}</td>
                  </tr>
                  <tr>
                    <td className="py-1 text-slate-500 text-xs">= per MMBtu of cargo</td>
                    <td className="py-1 text-right text-slate-400 text-xs">
                      {fmtUsdPerMmbtu(result.costs.shipping_cost_usd_per_mmbtu)}
                    </td>
                  </tr>
                </tbody>
              </table>
              <p className="text-[11px] text-slate-500 mt-2">
                Boil-off is priced as cargo value lost at the destination benchmark, minus the bunker fuel it lets
                the vessel avoid buying (see app/analytics/route_calculator.py) - a negative figure means the fuel
                it displaces is worth more than the cargo lost, a real and common outcome at current fuel prices.
              </p>
            </Panel>

            <Panel title="Result" source={result.result.destination_benchmark ? `benchmark: ${result.result.destination_benchmark}` : undefined}>
              {result.result.destination_price_usd_per_mmbtu == null ? (
                <p className="text-slate-500 text-sm">
                  No benchmark price available for {result.destination.country} yet - shipping cost is still
                  computed above, but a netback/profit figure needs a destination price to compare against.
                </p>
              ) : (
                <table className="w-full text-sm">
                  <tbody>
                    <tr className="border-b border-slate-800/60">
                      <td className="py-1.5 text-slate-400">Destination benchmark price</td>
                      <td className="py-1.5 text-right text-slate-200">
                        {fmtUsdPerMmbtu(result.result.destination_price_usd_per_mmbtu)}/MMBtu
                      </td>
                    </tr>
                    <tr className="border-b border-slate-800/60">
                      <td className="py-1.5 text-slate-400">Shipping cost</td>
                      <td className="py-1.5 text-right text-slate-200">
                        -{fmtUsdPerMmbtu(result.costs.shipping_cost_usd_per_mmbtu)}/MMBtu
                      </td>
                    </tr>
                    <tr className="border-b border-slate-800/60">
                      <td className="py-1.5 text-slate-400">Regasification fee</td>
                      <td className="py-1.5 text-right text-slate-200">
                        -{fmtUsdPerMmbtu(result.costs.regas_fee_usd_per_mmbtu)}/MMBtu
                      </td>
                    </tr>
                    <tr className="border-t border-slate-700 font-semibold">
                      <td className="py-2 text-slate-300">Netback after shipping</td>
                      <td className="py-2 text-right text-emerald-400">
                        {fmtUsdPerMmbtu(result.result.netback_usd_per_mmbtu)}/MMBtu
                      </td>
                    </tr>
                    <tr>
                      <td className="py-1.5 text-slate-400">Cargo this voyage</td>
                      <td className="py-1.5 text-right text-slate-200">{result.vessel.cargo_mmbtu.toLocaleString()} MMBtu</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 text-slate-400">Total voyage revenue</td>
                      <td className="py-1.5 text-right text-slate-200">{fmtUsd(result.result.total_revenue_usd)}</td>
                    </tr>
                    <tr className="border-t border-slate-700 font-semibold">
                      <td className="py-2 text-slate-300">Total voyage profit</td>
                      <td className="py-2 text-right text-emerald-400">{fmtUsd(result.result.total_profit_usd)}</td>
                    </tr>
                    {result.result.margin_over_us_feedgas_usd_per_mmbtu != null && (
                      <tr>
                        <td className="py-1.5 text-slate-400 text-xs">Margin over US feedgas + tolling cost</td>
                        <td className="py-1.5 text-right text-slate-300 text-xs">
                          {fmtUsdPerMmbtu(result.result.margin_over_us_feedgas_usd_per_mmbtu)}/MMBtu
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              )}
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
