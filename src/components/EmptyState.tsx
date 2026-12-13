import type { ReactNode } from "react";

export default function EmptyState({ children }: { children: ReactNode }) {
  return <p className="rounded-md border border-dashed border-line bg-white px-4 py-6 text-center text-muted">{children}</p>;
}
