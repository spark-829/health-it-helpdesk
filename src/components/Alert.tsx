export default function Alert({ message }: { message: string | null | undefined }) {
  if (!message) return null;
  return (
    <div role="alert" className="rounded-md border border-danger bg-[#fde8e7] px-3 py-2 text-danger font-medium">
      {message}
    </div>
  );
}
