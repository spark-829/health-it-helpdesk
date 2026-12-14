export default function Alert({ message, onRetry }: { message: string | null | undefined; onRetry?: () => void }) {
  if (!message) return null;
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-danger bg-[#fde8e7] px-3 py-2 text-danger font-medium">
      <span>{message}</span>
      {onRetry && <button type="button" className="btn btn-ghost !py-1" onClick={onRetry}>Try again</button>}
    </div>
  );
}
