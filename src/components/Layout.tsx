import { Suspense, useState, type FormEvent } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router";
import PageErrorBoundary from "./PageErrorBoundary";
import { useAuth } from "../lib/auth";
import Icon from "./Icon";

const STAFF_NAV = [
  ["/", "Home", "home"], ["/tickets", "Tickets", "ticket"], ["/visits", "Site visits", "visit"],
  ["/accounts", "Account requests", "key"], ["/efhsis", "eFHSIS", "grid"], ["/faq", "FAQ", "faq"],
  ["/reports", "Reports", "report"], ["/facilities", "Facilities", "building"],
];
const FACILITY_NAV = [
  ["/", "Home", "home"], ["/tickets/new", "Submit a request", "plus"], ["/accounts", "Account requests", "key"],
  ["/efhsis", "eFHSIS status", "grid"], ["/faq", "FAQ", "faq"],
];

export default function Layout() {
  const { profile, isStaff, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const nav = useNavigate();
  const loc = useLocation();
  const items = isStaff ? STAFF_NAV : FACILITY_NAV;

  function search(e: FormEvent) {
    e.preventDefault();
    const t = q.trim().replace(/^#/, "");
    if (!t) return;
    if (/^\d+$/.test(t)) nav(`/tickets/${t}`);
    else nav(`/tickets?view=all&q=${encodeURIComponent(t)}`);
    setQ("");
  }

  const links = (
    <nav aria-label="Main" className="flex flex-col gap-1 p-3">
      {items.map(([to, label, icon]) => (
        <NavLink key={to} to={to} end={to === "/" || to === "/tickets/new" || to === "/accounts"} onClick={() => setOpen(false)}
          className={({ isActive }) => `sidebar-link ${isActive ? "active" : ""}`}>
          <Icon name={icon} />{label}
        </NavLink>
      ))}
    </nav>
  );

  return (
    <div className="flex min-h-screen flex-col">
      <div className="no-print bg-[#1f2a33] px-3 py-1 text-center text-sm text-white">
        Demo with fictional data. Not an official DOH system.
      </div>
      <div className="flex flex-1">
        <aside className="no-print hidden w-56 shrink-0 border-r border-line bg-white min-[900px]:block" aria-label="Sidebar">
          <div className="px-4 pt-4 text-lg font-bold text-primary-dark">Health IT Helpdesk</div>
          {links}
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="no-print flex flex-wrap items-center gap-2 border-b border-line bg-white px-3 py-2">
            <button className="btn btn-ghost btn-sm min-[900px]:!hidden" aria-expanded={open} aria-controls="mobile-nav" onClick={() => setOpen(!open)}>
              <Icon name="menu" />Menu
            </button>
            <form onSubmit={search} className="flex-1 min-w-[160px] max-w-md" role="search">
              <input className="input" type="search" aria-label="Search tickets by number or subject"
                placeholder="Search tickets" value={q} onChange={(e) => setQ(e.target.value)} />
            </form>
            <details className="relative ml-auto">
              <summary className="cursor-pointer rounded-md border border-line px-3 py-1.5 font-semibold">{profile?.full_name}</summary>
              <div className="absolute right-0 z-30 mt-1 w-60 rounded-md border border-line bg-white p-3 shadow-lg">
                <p className="font-semibold">{profile?.full_name}</p>
                <p className="text-sm text-muted">{profile?.title ?? ""}</p>
                <p className="mb-2 text-sm text-muted">Role: {profile?.role}</p>
                <button className="btn btn-ghost btn-sm w-full" onClick={() => signOut()}>Sign out</button>
              </div>
            </details>
          </header>
          {open && <div id="mobile-nav" className="no-print border-b border-line bg-white min-[900px]:hidden">{links}</div>}
          <main className="flex-1 p-4" key={loc.pathname.split("/")[1]}>
            <PageErrorBoundary resetKey={loc.pathname}>
              <Suspense fallback={<p>Loading...</p>}><Outlet /></Suspense>
            </PageErrorBoundary>
          </main>
        </div>
      </div>
    </div>
  );
}
