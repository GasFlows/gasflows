import { Link } from "react-router-dom";

function Section({ title, children }) {
  return (
    <div className="bg-slate-900/45 backdrop-blur-md border border-slate-700/60 rounded-xl p-4">
      <h2 className="text-sm font-semibold text-slate-200 uppercase tracking-wide mb-2">{title}</h2>
      <ul className="space-y-2 text-sm text-slate-300">{children}</ul>
    </div>
  );
}

function Source({ name, children }) {
  return (
    <li>
      <span className="font-medium text-slate-100">{name}</span> — <span className="text-slate-400">{children}</span>
    </li>
  );
}

export default function DataSourcesPage() {
  return (
    <div className="space-y-4 max-w-3xl">
      <header>
        <h1 className="text-xl font-bold tracking-tight">Data Sources</h1>
        <p className="text-sm text-slate-500">
          Every panel on this site is built from one of the free public sources below, or is a GasFlows-derived
          model built on top of them (marked as such). See the{" "}
          <Link to="/about" className="text-sky-400 hover:underline">
            About
          </Link>{" "}
          page for the general disclaimer that applies to all of it.
        </p>
      </header>

      <Section title="Trade &amp; Storage (Dashboard)">
        <Source name="JODI-Gas World Database">
          monthly LNG import/export volumes by country, ~1 month reporting lag.
        </Source>
        <Source name="GIE ALSI (Gas Infrastructure Europe)">
          daily send-out and inventory levels for ~30 EU LNG import terminals.
        </Source>
      </Section>

      <Section title="Terminals, Projects &amp; Fleet">
        <Source name="IGU World LNG Report 2026">
          liquefaction and regasification terminal capacities, the upcoming liquefaction project pipeline, the
          global active LNG fleet reference list (Appendix 3), and the newbuild orderbook (Section 6.4) —
          published annually, so this is a periodic snapshot, not a live feed.
        </Source>
        <Source name="AISstream.io">
          free terrestrial AIS vessel positions (~40nm/75km range from shore only — mid-ocean vessels are
          structurally invisible to this or any other free AIS source) and the port arrival/departure history
          derived from them.
        </Source>
        <Source name="Curated trade-press samples">
          individually reported LNG carrier charter fixtures and vessel asset values (Clarksons/VesselsValue-style
          figures that surfaced in free trade press) — sparse, individually sourced samples, not a systematic
          rate feed.
        </Source>
      </Section>

      <Section title="Trade Flow Map">
        <Source name="Curated dominant trade lanes">
          two routes are cited to IGU's 2025 voyage counts; the rest are GasFlows' own estimates from known export
          capacity and buyer relationships, not measured bilateral flows — each route's note says which.
        </Source>
        <Source name="OpenStreetMap">map tiles.</Source>
        <Source name="GasFlows route-profitability model (derived)">
          an estimated netback per trade lane from real destination gas-price benchmarks and a distance-based
          shipping-cost estimate — a structural estimate for comparing lanes, not a market quote.
        </Source>
      </Section>

      <Section title="Market Data">
        <Source name="EIA (US Energy Information Administration)">
          Henry Hub daily spot price (RNGWHHD).
        </Source>
        <Source name="World Bank Pink Sheet (Commodity Markets Outlook)">
          Europe and Japan LNG monthly benchmark prices — track the same underlying markets as ICE TTF and Platts
          JKM respectively, but are customs-derived monthly averages, not those proprietary daily instruments.
        </Source>
        <Source name="Yahoo Finance (unofficial free API)">
          listed LNG shipping company quotes and financial/credit ratios, exchange-delayed ~15-20 minutes.
        </Source>
        <Source name="UP Indices (up-indices.com)">
          the one freely published value behind GasFlows' own "UPI World LNG Shipping Index" tracker — UP Indices'
          real-time feed and full history are subscription-only, so this site reconstructs a tracker from public
          constituent weights and Yahoo Finance prices instead. Not the licensed index.
        </Source>
      </Section>

      <Section title="Fundamentals">
        <Source name="GasFlows freight tightness index (derived)">
          a ton-mile demand vs. fleet-supply model built from the JODI, IGU and fleet data above — a directional
          fundamentals signal, not a market rate quote.
        </Source>
        <Source name="GasFlows LNG supply-demand balance (derived)">
          same underlying data, projected against the committed liquefaction project pipeline.
        </Source>
      </Section>

      <Section title="News">
        <Source name="RSS feeds">
          LNG Prime, gCaptain, Hellenic Shipping News, Offshore Energy, Splash247, Seatrade Maritime, MarineLink,
          Natural Gas Intelligence, TradeWinds, and Lloyd's List — headline and teaser text only, filtered for LNG
          relevance.
        </Source>
      </Section>
    </div>
  );
}
