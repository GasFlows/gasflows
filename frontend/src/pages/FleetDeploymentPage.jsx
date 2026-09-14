import { useState } from "react";
import { api } from "../api";
import Panel from "../components/Panel";

const inputClass =
  "bg-slate-950/60 border border-slate-800 rounded-md text-xs px-1.5 py-1 text-slate-200 w-full focus:outline-none focus:border-sky-600";

function fmtUsd(v) {
  if (v == null) return "—";
  return `$${Math.round(v).toLocaleString()}`;
}
function fmtUsdM(v) {
  if (v == null) return "—";
  return `$${(v / 1e6).toFixed(2)}M`;
}

let uid = 0;
function nextKey(prefix) {
  uid += 1;
  return `${prefix}${uid}`;
}

function blankVessel() {
  return {
    key: nextKey("V"), label: "New vessel type", cabin_capacity_m3: 174000, cargo_capacity_m3: 156600,
    service_speed_knots: 19.5, evaporation_rate_pct_per_day: 0.14, main_engine_consumption_m3_per_day: 289.6,
    aux_engine_consumption_nav_m3_per_day: 18.7, aux_engine_consumption_berth_m3_per_day: 27.1,
    handling_efficiency_m3_per_day: 276000, daily_charter_hire_usd: 91084, ship_price_usd: 170000000,
    base_annual_crew_cost_usd: 854667, port_charge_usd_per_call: 90000, num_self_owned: 2, num_time_chartered: 1,
  };
}
function blankRoute() {
  return {
    key: nextKey("R"), label: "New route", loading_port: "", discharge_port: "", round_trip_distance_nm: 4000,
    annual_demand_m3: 8000000, maneuver_range_pct: 0.04, annual_min_departure_frequency: 37,
    cargo_value_usd_per_m3: 205,
  };
}
const DEFAULT_FACTORS = {
  annual_operating_days: 345, voyage_reserve_factor: 0.2, nonproductive_berthing_factor: 0.5,
  other_reasons_berthing_factor: 0.1, precool_time_days: 1 / 24, purge_time_days: 5 / 24,
  annual_ownership_cost_factor: 0.1, fuel_surplus_factor: 0.0463, voyage_insurance_rate: 0.001,
  crew_cost_covid_multiplier: 1.5, insurance_rate_annual: 0.02, maintenance_rate_annual: 0.025,
  moistening_rate_of_fuel: 0.15, subsistence_rate_of_crew: 0.2, management_rate_of_crew: 0.4,
  depreciation_life_years: 35, residual_value_rate: 0.1, capital_interest_rate: 0.04,
  handling_fee_usd_per_m3: 0.555,
};

const VESSEL_FIELDS = [
  ["label", "Label", "text"], ["cabin_capacity_m3", "Cabin capacity (m3)", "num"],
  ["cargo_capacity_m3", "Cargo capacity (m3)", "num"], ["service_speed_knots", "Speed (kn)", "num"],
  ["evaporation_rate_pct_per_day", "Evaporation (%/day)", "num"],
  ["main_engine_consumption_m3_per_day", "Main engine (m3/day)", "num"],
  ["aux_engine_consumption_nav_m3_per_day", "Aux @ sea (m3/day)", "num"],
  ["aux_engine_consumption_berth_m3_per_day", "Aux @ berth (m3/day)", "num"],
  ["handling_efficiency_m3_per_day", "Handling eff. (m3/day)", "num"],
  ["daily_charter_hire_usd", "Daily charter hire ($)", "num"], ["ship_price_usd", "Ship price ($)", "num"],
  ["base_annual_crew_cost_usd", "Base annual crew cost ($)", "num"],
  ["port_charge_usd_per_call", "Port charge/call ($)", "num"],
  ["num_self_owned", "# self-owned", "num"], ["num_time_chartered", "# time-chartered", "num"],
];
const ROUTE_FIELDS = [
  ["label", "Label", "text"], ["loading_port", "Loading port", "text"], ["discharge_port", "Discharge port", "text"],
  ["round_trip_distance_nm", "Round trip distance (nm)", "num"], ["annual_demand_m3", "Annual demand (m3)", "num"],
  ["maneuver_range_pct", "Maneuver range (0-1)", "num"], ["annual_min_departure_frequency", "Min frequency (voyages/yr)", "num"],
  ["cargo_value_usd_per_m3", "Cargo value ($/m3)", "num"],
];
const FACTOR_FIELDS = [
  ["annual_operating_days", "Annual operating days"], ["voyage_reserve_factor", "Voyage reserve factor (rho)"],
  ["nonproductive_berthing_factor", "Nonproductive berthing factor"],
  ["other_reasons_berthing_factor", "Other-reasons berthing factor (beta)"],
  ["precool_time_days", "Precool time (days)"], ["purge_time_days", "Purge time (days)"],
  ["annual_ownership_cost_factor", "Annual ownership cost factor (theta)"],
  ["fuel_surplus_factor", "Fuel surplus factor (epsilon)"], ["voyage_insurance_rate", "Voyage insurance rate (phi)"],
  ["crew_cost_covid_multiplier", "Crew cost multiplier"], ["insurance_rate_annual", "Annual insurance rate"],
  ["maintenance_rate_annual", "Annual maintenance rate"], ["moistening_rate_of_fuel", "Moistening rate of fuel"],
  ["subsistence_rate_of_crew", "Subsistence rate of crew"], ["management_rate_of_crew", "Management rate of crew"],
  ["depreciation_life_years", "Depreciation life (years)"], ["residual_value_rate", "Residual value rate"],
  ["capital_interest_rate", "Capital interest rate"], ["handling_fee_usd_per_m3", "Handling fee ($/m3)"],
];

function EditableTable({ rows, setRows, fields, blankRow, keyLabel }) {
  function update(i, field, value, type) {
    const next = [...rows];
    next[i] = { ...next[i], [field]: type === "num" ? Number(value) : value };
    setRows(next);
  }
  function remove(i) {
    setRows(rows.filter((_, idx) => idx !== i));
  }
  return (
    <div className="overflow-x-auto">
      <table className="text-xs min-w-[900px]">
        <thead className="text-slate-500 uppercase">
          <tr>
            {fields.map(([f, label]) => (
              <th key={f} className="text-left px-1.5 py-1 whitespace-nowrap">{label}</th>
            ))}
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={row.key} className="border-t border-slate-800/60">
              {fields.map(([f, , type]) => (
                <td key={f} className="px-1.5 py-1">
                  <input
                    className={inputClass}
                    style={{ minWidth: type === "text" ? 110 : 90 }}
                    value={row[f]}
                    onChange={(e) => update(i, f, e.target.value, type)}
                  />
                </td>
              ))}
              <td>
                <button onClick={() => remove(i)} className="text-red-400 hover:text-red-300 px-1">✕</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button
        onClick={() => setRows([...rows, blankRow()])}
        className="mt-2 text-xs px-2 py-1 rounded-md border border-slate-700 text-slate-400 hover:border-sky-500 hover:text-sky-300"
      >
        + Add {keyLabel}
      </button>
    </div>
  );
}

export default function FleetDeploymentPage() {
  const [vesselTypes, setVesselTypes] = useState([blankVessel()]);
  const [routes, setRoutes] = useState([blankRoute()]);
  const [factors, setFactors] = useState(DEFAULT_FACTORS);
  const [fuelPrice, setFuelPrice] = useState(150.29);
  const [sensitivityPct, setSensitivityPct] = useState(10);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [source, setSource] = useState(null);

  async function loadCaseStudy() {
    setLoading(true);
    setError(null);
    try {
      const cs = await api.fleetDeploymentCaseStudy();
      setVesselTypes(cs.vessel_types);
      setRoutes(cs.routes);
      setFactors(cs.factors);
      setFuelPrice(cs.fuel_price_usd_per_m3);
      setSensitivityPct(cs.sensitivity_change_pct);
      setSource(cs.source);
      setResult(null);
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }

  async function handleCompute() {
    setLoading(true);
    setError(null);
    try {
      const body = {
        fuel_price_usd_per_m3: fuelPrice,
        vessel_types: vesselTypes,
        routes,
        factors,
        sensitivity_change_pct: sensitivityPct,
      };
      const data = await api.fleetDeploymentCompute(body);
      setResult(data);
    } catch (e) {
      setError(e);
      setResult(null);
    } finally {
      setLoading(false);
    }
  }

  const vesselLabel = (key) => vesselTypes.find((v) => v.key === key)?.label ?? key;
  const routeLabel = (key) => routes.find((r) => r.key === key)?.label ?? key;

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-xl font-bold tracking-tight">Multi-Route Fleet Deployment Optimizer</h1>
        <p className="text-sm text-slate-500">
          Implements Zhao, Wang, Wang, Cheng &amp; Liu (2022),{" "}
          <a
            href="https://www.mdpi.com/2077-1312/10/12/2034"
            target="_blank"
            rel="noreferrer"
            className="text-sky-400 hover:underline"
          >
            "Fleet Deployment Optimization for LNG Shipping Vessels Considering the Influence of Mixed Factors,"
            J. Mar. Sci. Eng. 10(12), 2034
          </a>
          : minimizes a fleet's annual voyage + running + capital cost across vessel types and routes, subject to
          cargo-demand and minimum-sailing-frequency constraints, via a real mixed-integer optimizer (not a
          heuristic). Add your own vessels/routes below, or load the paper's own worked example.
        </p>
      </header>

      <Panel title="Fleet &amp; Routes" actions={
        <button
          onClick={loadCaseStudy}
          disabled={loading}
          className="text-xs px-2 py-1 rounded-md border border-sky-700 text-sky-300 hover:bg-sky-500/10"
        >
          Load paper's case study
        </button>
      }>
        <div className="space-y-4">
          <div>
            <div className="text-xs uppercase text-slate-500 mb-1">Fuel price ($/m3 LNG fuel)</div>
            <input
              className={inputClass}
              style={{ maxWidth: 140 }}
              value={fuelPrice}
              onChange={(e) => setFuelPrice(Number(e.target.value))}
            />
          </div>
          <div>
            <div className="text-xs uppercase text-slate-500 mb-1">Vessel types</div>
            <EditableTable rows={vesselTypes} setRows={setVesselTypes} fields={VESSEL_FIELDS} blankRow={blankVessel} keyLabel="vessel type" />
          </div>
          <div>
            <div className="text-xs uppercase text-slate-500 mb-1">Routes</div>
            <EditableTable rows={routes} setRows={setRoutes} fields={ROUTE_FIELDS} blankRow={blankRoute} keyLabel="route" />
          </div>
          <div>
            <button
              onClick={() => setShowAdvanced((s) => !s)}
              className="text-xs text-slate-400 hover:text-slate-200 underline"
            >
              {showAdvanced ? "Hide" : "Show"} advanced model factors ({FACTOR_FIELDS.length})
            </button>
            {showAdvanced && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-2">
                {FACTOR_FIELDS.map(([f, label]) => (
                  <label key={f} className="text-[11px] text-slate-400">
                    {label}
                    <input
                      className={inputClass}
                      value={factors[f]}
                      onChange={(e) => setFactors({ ...factors, [f]: Number(e.target.value) })}
                    />
                  </label>
                ))}
              </div>
            )}
          </div>
          <div className="flex items-center gap-3">
            <label className="text-xs text-slate-400">
              Sensitivity bump %
              <input
                className={inputClass}
                style={{ maxWidth: 80 }}
                value={sensitivityPct}
                onChange={(e) => setSensitivityPct(Number(e.target.value))}
              />
            </label>
            <button
              onClick={handleCompute}
              disabled={loading}
              className="px-4 py-2 rounded-md text-sm font-medium bg-sky-500/20 text-sky-300 hover:bg-sky-500/30 disabled:opacity-40"
            >
              {loading ? "Computing…" : "Compute"}
            </button>
          </div>
          {error && <p className="text-red-400 text-xs">Failed ({error.message})</p>}
          {source && <p className="text-[11px] text-slate-500">{source}</p>}
        </div>
      </Panel>

      {result && (
        <>
          <Panel title="Voyage Time (Table 4 style)" source="days per round trip, per vessel type x route">
            <div className="overflow-x-auto">
              <table className="w-full text-xs min-w-[700px]">
                <thead className="text-slate-500 uppercase">
                  <tr>
                    <th className="text-left py-1 px-1.5">Vessel</th>
                    <th className="text-left py-1 px-1.5">Route</th>
                    <th className="text-right py-1 px-1.5">Sailing</th>
                    <th className="text-right py-1 px-1.5">Productive berth</th>
                    <th className="text-right py-1 px-1.5">Nonproductive</th>
                    <th className="text-right py-1 px-1.5">Other reasons</th>
                    <th className="text-right py-1 px-1.5">Total berthing</th>
                    <th className="text-right py-1 px-1.5">Round trip</th>
                    <th className="text-right py-1 px-1.5">Max voyages/yr</th>
                  </tr>
                </thead>
                <tbody>
                  {result.voyage_time_table.map((row, i) => (
                    <tr key={i} className="border-t border-slate-800/60">
                      <td className="px-1.5 py-1 text-slate-300">{row.vessel_label}</td>
                      <td className="px-1.5 py-1 text-slate-400">{row.route_label}</td>
                      <td className="px-1.5 py-1 text-right">{row.sailing_days.toFixed(2)}</td>
                      <td className="px-1.5 py-1 text-right">{row.productive_berthing_days.toFixed(2)}</td>
                      <td className="px-1.5 py-1 text-right">{row.nonproductive_berthing_days.toFixed(2)}</td>
                      <td className="px-1.5 py-1 text-right">{row.other_reasons_berthing_days.toFixed(2)}</td>
                      <td className="px-1.5 py-1 text-right">{row.berthing_days.toFixed(2)}</td>
                      <td className="px-1.5 py-1 text-right font-medium">{row.round_trip_days.toFixed(2)}</td>
                      <td className="px-1.5 py-1 text-right">{row.max_voyages_per_ship.toFixed(1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          <Panel title="Cost Calculation Table (Table 5 style)" source="USD per single voyage / per year">
            <div className="overflow-x-auto">
              <table className="w-full text-xs min-w-[1100px]">
                <thead className="text-slate-500 uppercase">
                  <tr>
                    <th className="text-left py-1 px-1.5">Vessel</th>
                    <th className="text-left py-1 px-1.5">Route</th>
                    <th className="text-right py-1 px-1.5">Fuel</th>
                    <th className="text-right py-1 px-1.5">Port</th>
                    <th className="text-right py-1 px-1.5">Handling</th>
                    <th className="text-right py-1 px-1.5">Other var.</th>
                    <th className="text-right py-1 px-1.5">Single voyage</th>
                    <th className="text-right py-1 px-1.5">Annual capital</th>
                    <th className="text-right py-1 px-1.5">Annual running (owned)</th>
                    <th className="text-right py-1 px-1.5">Annual charter hire</th>
                  </tr>
                </thead>
                <tbody>
                  {result.cost_calculation_table.map((row, i) => (
                    <tr key={i} className="border-t border-slate-800/60">
                      <td className="px-1.5 py-1 text-slate-300">{row.vessel_label}</td>
                      <td className="px-1.5 py-1 text-slate-400">{row.route_label}</td>
                      <td className="px-1.5 py-1 text-right">{fmtUsd(row.fuel_cost_usd)}</td>
                      <td className="px-1.5 py-1 text-right">{fmtUsd(row.port_charge_usd)}</td>
                      <td className="px-1.5 py-1 text-right">{fmtUsd(row.handling_charge_usd)}</td>
                      <td className="px-1.5 py-1 text-right">{fmtUsd(row.other_variable_cost_usd)}</td>
                      <td className="px-1.5 py-1 text-right font-medium">{fmtUsd(row.single_voyage_total_usd)}</td>
                      <td className="px-1.5 py-1 text-right">{fmtUsd(row.annual_capital_cost_usd)}</td>
                      <td className="px-1.5 py-1 text-right">{fmtUsd(row.annual_running_cost_self_owned_usd)}</td>
                      <td className="px-1.5 py-1 text-right">{fmtUsd(row.annual_charter_hire_usd)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Panel
              title="Optimal Fleet Deployment &amp; Frequency (Table 6 style)"
              source={result.optimal_deployment.feasible ? undefined : result.optimal_deployment.infeasibility_reason}
            >
              {!result.optimal_deployment.feasible ? (
                <p className="text-red-400 text-sm">Infeasible with the current inputs - loosen a demand band, lower the minimum frequency, or add ships.</p>
              ) : (
                <>
                  <table className="w-full text-xs mb-3">
                    <thead className="text-slate-500 uppercase">
                      <tr>
                        <th className="text-left py-1 px-1.5">Vessel</th>
                        <th className="text-left py-1 px-1.5">Route</th>
                        <th className="text-right py-1 px-1.5">Ships</th>
                        <th className="text-right py-1 px-1.5">Voyages/yr</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.optimal_deployment.ships_per_route
                        .filter((r) => r.ships > 0)
                        .map((r, i) => (
                          <tr key={i} className="border-t border-slate-800/60">
                            <td className="px-1.5 py-1 text-slate-300">{vesselLabel(r.vessel_key)}</td>
                            <td className="px-1.5 py-1 text-slate-400">{routeLabel(r.route_key)}</td>
                            <td className="px-1.5 py-1 text-right">{r.ships}</td>
                            <td className="px-1.5 py-1 text-right">
                              {result.optimal_deployment.voyages_per_route
                                .find((v) => v.vessel_key === r.vessel_key && v.route_key === r.route_key)
                                ?.voyages.toFixed(1)}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                  <table className="w-full text-xs mb-3">
                    <thead className="text-slate-500 uppercase">
                      <tr>
                        <th className="text-left py-1 px-1.5">Route</th>
                        <th className="text-right py-1 px-1.5">Annual cargo (m3)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.optimal_deployment.cargo_per_route.map((r, i) => (
                        <tr key={i} className="border-t border-slate-800/60">
                          <td className="px-1.5 py-1 text-slate-300">{routeLabel(r.route_key)}</td>
                          <td className="px-1.5 py-1 text-right">{Math.round(r.cargo_m3).toLocaleString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="text-xs space-y-1">
                    <div className="flex justify-between"><span className="text-slate-400">Voyage cost</span><span>{fmtUsdM(result.optimal_deployment.voyage_cost_total_usd)}</span></div>
                    <div className="flex justify-between"><span className="text-slate-400">Running cost</span><span>{fmtUsdM(result.optimal_deployment.running_cost_total_usd)}</span></div>
                    <div className="flex justify-between"><span className="text-slate-400">Capital cost</span><span>{fmtUsdM(result.optimal_deployment.capital_cost_total_usd)}</span></div>
                    <div className="flex justify-between font-semibold text-slate-100 border-t border-slate-700 pt-1"><span>Total annual cost</span><span>{fmtUsdM(result.optimal_deployment.total_cost_usd)}</span></div>
                  </div>
                </>
              )}
            </Panel>

            <Panel title="Naive Baseline Comparison (Table 7 style)" source="same fleet, ships split evenly across routes without optimizing">
              {!result.traditional_baseline.feasible ? (
                <p className="text-red-400 text-sm">Could not compute the baseline scenario.</p>
              ) : (
                <>
                  <table className="w-full text-xs mb-3">
                    <thead className="text-slate-500 uppercase">
                      <tr>
                        <th className="text-left py-1 px-1.5">Vessel</th>
                        <th className="text-left py-1 px-1.5">Route</th>
                        <th className="text-right py-1 px-1.5">Ships</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.traditional_baseline.ships_per_route
                        .filter((r) => r.ships > 0)
                        .map((r, i) => (
                          <tr key={i} className="border-t border-slate-800/60">
                            <td className="px-1.5 py-1 text-slate-300">{vesselLabel(r.vessel_key)}</td>
                            <td className="px-1.5 py-1 text-slate-400">{routeLabel(r.route_key)}</td>
                            <td className="px-1.5 py-1 text-right">{r.ships}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                  <div className="text-xs space-y-1">
                    <div className="flex justify-between font-semibold text-slate-100"><span>Total annual cost (naive)</span><span>{fmtUsdM(result.traditional_baseline.total_cost_usd)}</span></div>
                    <div className="flex justify-between font-semibold text-slate-100"><span>Total annual cost (optimized)</span><span>{fmtUsdM(result.optimal_deployment.total_cost_usd)}</span></div>
                    {result.savings_pct != null && (
                      <div className="flex justify-between font-semibold text-emerald-400 border-t border-slate-700 pt-1">
                        <span>Savings from optimization</span><span>{result.savings_pct.toFixed(2)}%</span>
                      </div>
                    )}
                  </div>
                </>
              )}
            </Panel>
          </div>

          <Panel title="Sensitivity Analysis (Table 8 style)" source={`each factor bumped +${sensitivityPct}%, holding the optimized allocation`}>
            <table className="w-full text-xs">
              <thead className="text-slate-500 uppercase">
                <tr>
                  <th className="text-left py-1 px-1.5">Factor</th>
                  <th className="text-right py-1 px-1.5">Cost change ($)</th>
                  <th className="text-right py-1 px-1.5">Cost change (%)</th>
                  <th className="text-right py-1 px-1.5">Sensitivity coefficient</th>
                </tr>
              </thead>
              <tbody>
                {result.sensitivity_analysis.map((row, i) => (
                  <tr key={i} className="border-t border-slate-800/60">
                    <td className="px-1.5 py-1 text-slate-300">{row.label}</td>
                    <td className="px-1.5 py-1 text-right">{fmtUsd(row.cost_change_usd)}</td>
                    <td className="px-1.5 py-1 text-right">{row.cost_change_pct.toFixed(2)}%</td>
                    <td className="px-1.5 py-1 text-right font-medium">{row.sensitivity_coefficient.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>

          <p className="text-[11px] text-slate-500">{result.methodology}</p>
        </>
      )}
    </div>
  );
}
