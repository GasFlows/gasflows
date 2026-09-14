import { Link, NavLink } from "react-router-dom";
import Logo from "./Logo";

const linkClass = ({ isActive }) =>
  `px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
    isActive ? "bg-sky-500/20 text-sky-300" : "text-slate-400 hover:text-slate-100 hover:bg-slate-800/60"
  }`;

export default function NavBar() {
  return (
    <nav className="flex items-center justify-between gap-3 border-b border-slate-800 pb-3 mb-4">
      <div className="flex items-center gap-1 flex-wrap">
        <NavLink to="/" end className={linkClass}>
          Dashboard
        </NavLink>
        <NavLink to="/map" className={linkClass}>
          Trade Flow Map
        </NavLink>
        <NavLink to="/ports" className={linkClass}>
          Ports
        </NavLink>
        <NavLink to="/route-calculator" className={linkClass}>
          Route Calculator
        </NavLink>
        <NavLink to="/fleet-deployment" className={linkClass}>
          Fleet Deployment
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
      </div>
      <Link to="/" className="shrink-0 opacity-95 hover:opacity-100 transition-opacity">
        <Logo className="h-9 w-auto" />
      </Link>
    </nav>
  );
}
