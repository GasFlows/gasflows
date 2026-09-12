import { NavLink } from "react-router-dom";

const linkClass = ({ isActive }) =>
  `px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
    isActive ? "bg-sky-500/20 text-sky-300" : "text-slate-400 hover:text-slate-100 hover:bg-slate-800/60"
  }`;

export default function NavBar() {
  return (
    <nav className="flex items-center gap-1 border-b border-slate-800 pb-3 mb-4">
      <span className="text-sm font-bold tracking-tight text-slate-200 mr-4">GasFlows</span>
      <NavLink to="/" end className={linkClass}>
        Dashboard
      </NavLink>
      <NavLink to="/map" className={linkClass}>
        Trade Flow Map
      </NavLink>
      <NavLink to="/ports" className={linkClass}>
        Ports
      </NavLink>
      <NavLink to="/fleet" className={linkClass}>
        Fleet
      </NavLink>
      <NavLink to="/market" className={linkClass}>
        Market Data
      </NavLink>
      <NavLink to="/fundamentals" className={linkClass}>
        Fundamentals
      </NavLink>
      <NavLink to="/news" className={linkClass}>
        News
      </NavLink>
    </nav>
  );
}
