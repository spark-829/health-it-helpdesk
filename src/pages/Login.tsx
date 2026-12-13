import { useState, type FormEvent } from "react";
import { useAuth } from "../lib/auth";
import Alert from "../components/Alert";
import Fold from "../components/Fold";

const PASSWORD = "Helpdesk@2026";
const DEMOS = [
  ["ict.support@helpdesk-demo.test", "Rafael Dumalo", "ICT support agent (Computer Programmer I)"],
  ["ict.support2@helpdesk-demo.test", "Joanna Bayangan", "ICT support agent (Computer Programmer I)"],
  ["ictmu.head@helpdesk-demo.test", "Marites Lagman", "ICT unit head, approves the monthly report"],
  ["rhu.latrinidad@helpdesk-demo.test", "RHU La Trinidad", "Facility focal person, sees only their facility"],
  ["hospital.bauko@helpdesk-demo.test", "District Hospital Bauko", "Facility IT focal, sees only their facility"],
];
const DUTIES = [
  "Oversee iClinicSys and iHOMIS rollout (facilities, EMR status)",
  "Check hospital readiness for iHOMIS (checklist and score)",
  "Orient and train staff (training visits, persons trained)",
  "Install systems (installation visits)",
  "Site visits, troubleshooting and monitoring (visit log, tickets)",
  "Validate username and password requests, endorse to KMITS",
  "Track eFHSIS submission compliance",
  "Answer phone calls and keep FAQs (log a call, FAQ base)",
  "Prepare the monthly report of queries and actions",
  "Service statistics, subject to unit head approval",
];

export default function Login() {
  const { signIn, notice } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function go(e: string, p: string) {
    setBusy(true); setError(null);
    const err = await signIn(e, p);
    if (err) { setError(err); setBusy(false); }
  }
  function submit(ev: FormEvent) { ev.preventDefault(); void go(email, password); }

  return (
    <div className="min-h-screen">
      <div className="bg-[#1f2a33] px-3 py-1 text-center text-sm text-white">Demo with fictional data. Not an official DOH system.</div>
      <div className="mx-auto grid max-w-5xl gap-4 p-4 md:grid-cols-2">
        <div className="space-y-4">
          <h1 className="text-2xl font-bold text-primary-dark">Health IT Helpdesk</h1>
          <form onSubmit={submit} className="card space-y-3">
            <h2 className="text-lg">Sign in</h2>
            <Alert message={error ?? notice} />
            <label className="block"><span className="label">Email</span>
              <input className="input" type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
            <label className="block"><span className="label">Password</span>
              <input className="input" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
            <button className="btn w-full" disabled={busy}>{busy ? "Signing in..." : "Sign in"}</button>
          </form>
          <div className="card">
            <h2 className="mb-2 text-lg">Try a demo account</h2>
            <ul className="space-y-2">
              {DEMOS.map(([e, name, role]) => (
                <li key={e}>
                  <button className="btn btn-ghost w-full !justify-start text-left" disabled={busy} onClick={() => go(e, PASSWORD)}>
                    <span><b>Try as {name}</b><span className="block text-sm font-normal text-muted">{role}</span></span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="card self-start">
          <Fold title="What this demo shows" defaultOpen={typeof window !== "undefined" && window.innerWidth >= 768}>
            <p className="mb-2 text-muted">A support desk for a Computer Programmer I of a regional health office. All facilities, people and numbers are fictional. No patient data.</p>
            <ol className="list-decimal space-y-1 pl-5">{DUTIES.map((d) => <li key={d}>{d}</li>)}</ol>
          </Fold>
        </div>
      </div>
    </div>
  );
}
