/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import { useState } from 'react';
import { api, TENANT_ID } from '../../../lib/api';

export default function LookupPage() {
  const [reference, setReference] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function lookup(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setResult(null);
    setLoading(true);
    try {
      const data = await api<any>('/public/bookings/lookup', {
        method: 'POST',
        body: {
          tenantId: TENANT_ID,
          reference,
          email: email || undefined,
          phone: phone || undefined,
        },
      });
      setResult(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="text-3xl font-semibold">Look up a booking</h1>
      <p className="mt-2 text-sm text-neutral-600">
        Enter your booking reference and the email or phone used on the booking.
      </p>
      <form onSubmit={lookup} className="mt-6 grid gap-3 rounded-xl border p-4">
        <label className="text-sm">
          Booking reference
          <input
            className="mt-1 w-full rounded border px-3 py-2"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            required
          />
        </label>
        <label className="text-sm">
          Email
          <input
            className="mt-1 w-full rounded border px-3 py-2"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="text-sm">
          Phone
          <input
            className="mt-1 w-full rounded border px-3 py-2"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </label>
        <button
          className="rounded bg-black px-4 py-2 text-white disabled:opacity-50"
          disabled={loading}
        >
          {loading ? 'Looking up...' : 'Look up booking'}
        </button>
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
              <span className="text-neutral-500">Guest:</span> {result.guest_name}
            </div>
            <div>
              <span className="text-neutral-500">Check-in:</span> {result.check_in}
            </div>
            <div>
              <span className="text-neutral-500">Check-out:</span> {result.check_out}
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
