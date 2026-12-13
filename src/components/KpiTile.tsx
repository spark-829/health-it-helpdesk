import { Link } from "react-router";

export default function KpiTile({ label, value, to, alert }: { label: string; value: string | number; to?: string; alert?: boolean }) {
  const body = (
    <>
      <span className={`block text-2xl font-bold ${alert ? "text-danger" : "text-ink"}`}>{value}</span>
      <span className="block text-sm text-muted">{label}</span>
    </>
  );
  const cls = "card block no-underline hover:border-primary";
  return to ? <Link to={to} className={cls}>{body}</Link> : <div className={cls}>{body}</div>;
}
