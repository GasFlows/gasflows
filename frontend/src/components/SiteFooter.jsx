import { Link } from "react-router-dom";

export default function SiteFooter() {
  return (
    <footer className="mt-8 pt-4 border-t border-slate-800 flex justify-center gap-3 text-xs text-slate-600">
      <Link to="/about" className="hover:text-slate-400 hover:underline">
        About
      </Link>
      <span>·</span>
      <Link to="/data" className="hover:text-slate-400 hover:underline">
        Data Sources
      </Link>
    </footer>
  );
}
