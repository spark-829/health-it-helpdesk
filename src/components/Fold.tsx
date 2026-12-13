import type { ReactNode } from "react";

export default function Fold({ title, children, defaultOpen = false, onToggle }: {
  title: ReactNode; children: ReactNode; defaultOpen?: boolean; onToggle?: (open: boolean) => void;
}) {
  return (
    <details open={defaultOpen} onToggle={(e) => onToggle?.((e.currentTarget as HTMLDetailsElement).open)} className="group">
      <summary className="cursor-pointer font-semibold text-primary py-1">{title}</summary>
      <div className="pt-2">{children}</div>
    </details>
  );
}
