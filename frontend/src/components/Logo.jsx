// Brand mark: a small flow-wave pictogram (two stacked ripples, evoking
// both gas flow and open water) inside a dark blue rounded square - same
// treatment as favicon.svg - set on the same line as a "GasFlows" wordmark
// that rides a shallow curve, just enough to read as "flow" without
// undermining legibility. Set in Orbitron (bold, geometric, sharply
// squared-off corners - deliberately not a rounded/playful face). "Gas"
// and the wave icon's upper ripple pick up the site's own accent blue
// (sky-400, #38bdf8 - the same color used for chart lines and active nav
// state) so the logo reads as part of the same palette; "Flows" and the
// lower ripple stay flat white. Kept distinct from the site's DIN 1451
// body type on purpose, per the brand brief.
const ACCENT_BLUE = "#38bdf8";
const SQUARE_NAVY = "#0a1c38";

export default function Logo({ className = "" }) {
  return (
    <svg viewBox="0 0 147 34" className={className} role="img" aria-label="GasFlows">
      <defs>
        <path id="gf-flow-path" d="M 27 29 Q 87 24 143 29" fill="none" />
      </defs>

      {/* Wave pictogram, in front of the wordmark, on the same line */}
      <rect x="0" y="7" width="26" height="24" rx="6" ry="6" fill={SQUARE_NAVY} />
      <g fill="none" strokeWidth="2.4" strokeLinecap="round">
        <path d="M2 19 Q7.5 12 13 19 T24 19" stroke={ACCENT_BLUE} />
        <path d="M2 26 Q7.5 19 13 26 T24 26" stroke="#f8fafc" />
      </g>

      {/* Wordmark, on a shallow rising curve - just enough to read as "flow" */}
      <text
        fontFamily="'Orbitron', sans-serif"
        fontWeight="700"
        fontSize="18"
        letterSpacing="0.3"
        textAnchor="middle"
        fill="#f8fafc"
      >
        <textPath href="#gf-flow-path" startOffset="50%">
          <tspan fill={ACCENT_BLUE}>Gas</tspan>
          <tspan>Flows</tspan>
        </textPath>
      </text>
    </svg>
  );
}
