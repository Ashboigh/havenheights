/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import { useState } from 'react';
import { api, TENANT_ID } from '../../../lib/api';

export default function LookupPage() {
  const [bookingId, setBookingId] = useState('');
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState('');
  async function lookup(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setResult(null);
    try {
      const data = await api<any>(
        `/public/bookings/${encodeURIComponent(bookingId)}?tenantId=${encodeURIComponent(TENANT_ID)}`,
      );
      setResult(data);
    } catch (err: any) {
      setError(err.message);
    }
  }
  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="text-3xl font-semibold">Look up a booking</h1>
      <p className="mt-2 text-sm text-neutral-600">
        Enter your booking ID to see status and stay details.
      </p>
      <form onSubmit={lookup} className="mt-6 flex flex-col gap-3 sm:flex-row">
        <input
          className="w-full rounded border px-3 py-2"
          placeholder="Booking ID"
          value={bookingId}
          onChange={(e) => setBookingId(e.target.value)}
        />
        <button className="rounded bg-black px-4 py-2 text-white">Look up</button>
      </form>
      {error && (
        <p className="mt-4 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}
      {result && (
        <div className="mt-6 rounded-xl border p-4 text-sm">
          <div className="grid gap-2 sm:grid-cols-2">
            <div>
              <span className="text-neutral-500">Reference:</span> {result.reference}
            </div>
            <div>
              <span className="text-neutral-500">Status:</span> {result.status}
            </div>
            <div>
              <span className="text-neutral-500">Check-in:</span> {result.checkIn}
            </div>
            <div>
              <span className="text-neutral-500">Check-out:</span> {result.checkOut}
            </div>
            <div>
              <span className="text-neutral-500">Total:</span> {result.currency}{' '}
              {(Number(result.totalMinor) / 100).toFixed(2)}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
