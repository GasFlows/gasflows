import { fileURLToPath } from "url";
import path from "path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('tailwindcss').Config} */
export default {
  content: [path.join(__dirname, "index.html"), path.join(__dirname, "src/**/*.{js,jsx}")],
  theme: {
    extend: {
      // Replaces Tailwind's default neutral-gray "slate" scale with a
      // navy-tinted one, site-wide - every existing bg-slate-900,
      // border-slate-800, text-slate-400 etc. class (used throughout every
      // panel) picks this up automatically, no per-component edits needed.
      colors: {
        slate: {
          50: "#f1f5fb",
          100: "#e2e9f5",
          200: "#cdd9ec",
          300: "#a9bcda",
          400: "#7e93b8",
          500: "#5b7299",
          600: "#3e567d",
          700: "#2c4265",
          800: "#16294a",
          900: "#0c1c38",
          950: "#060f22",
        },
      },
      fontFamily: {
        // DIN 1451 (self-hosted D-DIN, see index.css @font-face) as the
        // site-wide default - everywhere that doesn't set an explicit font
        // class inherits this. The GasFlows logo sets its own font
        // (Quicksand) directly, so it's unaffected by this default.
        sans: ["D-DIN", "Arial Narrow", "Arial", "ui-sans-serif", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
