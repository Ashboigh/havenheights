import Link from 'next/link';

export default async function ConfirmationPage({
  params,
  searchParams,
}: {
  params: Promise<{ reference: string }>;
  searchParams: Promise<{ bookingId?: string }>;
}) {
  const { reference } = await params;
  const { bookingId } = await searchParams;
  return (
    <main className="mx-auto max-w-2xl px-4 py-16">
      <p className="text-sm font-medium text-green-700">Booking received</p>
      <h1 className="mt-2 text-3xl font-semibold">Confirmation</h1>
      <div className="mt-6 rounded-xl border p-6">
        <div className="text-sm text-neutral-600">Reference</div>
        <div className="mt-1 text-2xl font-semibold">{decodeURIComponent(reference)}</div>
        {bookingId && (
          <div className="mt-4 text-sm text-neutral-600">
            Booking ID: <span className="font-mono">{bookingId}</span>
          </div>
        )}
        <p className="mt-4 text-sm text-neutral-600">
          Your booking has been created. If payment is required, you’ll be contacted with next
          steps.
        </p>
      </div>
      <div className="mt-6 flex gap-3">
        <Link className="rounded bg-black px-4 py-2 text-white" href="/en/search">
          Book another stay
        </Link>
        <Link className="rounded border px-4 py-2" href="/en/bookings/lookup">
          Look up booking
        </Link>
      </div>
    </main>
  );
}
