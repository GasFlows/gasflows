// Brand mark: the exact same wave pictogram as favicon.svg (dark blue
// rounded square, two stacked ripples), scaled down 1:1 with that file so
// the nav-bar mark and the browser-tab icon are identical designs, not
// just similar - set on the same line as a "GasFlows" wordmark that rides
// a shallow curve, just enough to read as "flow" without undermining
// legibility. Set in Orbitron (bold, geometric, sharply squared-off
// corners - deliberately not a rounded/playful face). "Gas" and the wave
// icon's upper ripple pick up the site's own accent blue (sky-400,
// #38bdf8 - the same color used for chart lines and active nav state) so
// the logo reads as part of the same palette; "Flows" and the lower
// ripple stay flat white. Kept distinct from the site's DIN 1451 body
// type on purpose, per the brand brief.
//
// If favicon.svg's design changes, mirror the change here too (scale
// factor 0.5, then shift every y coordinate down by 7 to sit level with
// the wordmark).
const ACCENT_BLUE = "#38bdf8";
const SQUARE_NAVY = "#0a1c38";

export default function Logo({ className = "" }) {
  return (
    <svg viewBox="0 0 147 34" className={className} role="img" aria-label="GasFlows">
      <defs>
        <path id="gf-flow-path" d="M 27 29 Q 87 24 143 29" fill="none" />
      </defs>

      {/* Wave pictogram, in front of the wordmark, on the same line */}
      <rect x="0" y="7" width="26" height="26" rx="5" fill={SQUARE_NAVY} />
      <g fill="none" strokeWidth="2" strokeLinecap="round">
        <path d="M4.5 17 Q8.5 11 12.5 17 T20.5 17" stroke={ACCENT_BLUE} />
        <path d="M4.5 24 Q8.5 18 12.5 24 T20.5 24" stroke="#f8fafc" />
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
