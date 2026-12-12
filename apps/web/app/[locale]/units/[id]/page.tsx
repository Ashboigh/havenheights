/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import { useSearchParams, useRouter } from 'next/navigation';
import { use, useEffect, useState } from 'react';
import { api, TENANT_ID } from '../../../lib/api';

export default function UnitPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: unitId } = use(params);
  const search = useSearchParams();
  const router = useRouter();
  const [checkIn, setCheckIn] = useState(search.get('checkIn') ?? '');
  const [checkOut, setCheckOut] = useState(search.get('checkOut') ?? '');
  const [adults, setAdults] = useState(search.get('guests') ?? '2');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [quote, setQuote] = useState<any>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function loadQuote() {
    if (!checkIn || !checkOut) return;
    setError('');
    try {
      const q = await api<any>(
        `/units/${unitId}/quote?tenantId=${encodeURIComponent(TENANT_ID)}&checkIn=${checkIn}&checkOut=${checkOut}&adults=${adults}`,
      );
      setQuote(q);
    } catch (e: any) {
      setError(e.message);
      setQuote(null);
    }
  }

  useEffect(() => {
    loadQuote();
  }, []);

  async function book() {
    setLoading(true);
    setError('');
    try {
      const b = await api<any>('/public/bookings', {
        method: 'POST',
        body: {
          tenantId: TENANT_ID,
          unitId,
          guestName: name,
          guestEmail: email,
          guestPhone: phone,
          checkIn,
          checkOut,
          adults: Number(adults),
          children: 0,
          source: 'direct',
        },
      });
      router.push(
        `/en/confirmation/${encodeURIComponent(b.reference ?? b.id)}?bookingId=${encodeURIComponent(b.id)}`,
      );
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-3xl font-semibold">Book this unit</h1>
      <p className="mt-2 text-sm text-neutral-600">
        Review the price, enter guest details, and confirm.
      </p>
      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <div className="rounded-xl border p-4">
          <h2 className="font-medium">Stay details</h2>
          <div className="mt-3 grid gap-3">
            <label className="text-sm">
              Check-in
              <input
                className="mt-1 w-full rounded border px-3 py-2"
                type="date"
                value={checkIn}
                onChange={(e) => setCheckIn(e.target.value)}
              />
            </label>
            <label className="text-sm">
              Check-out
              <input
                className="mt-1 w-full rounded border px-3 py-2"
                type="date"
                value={checkOut}
                onChange={(e) => setCheckOut(e.target.value)}
              />
            </label>
            <label className="text-sm">
              Adults
              <input
                className="mt-1 w-full rounded border px-3 py-2"
                type="number"
                min="1"
                value={adults}
                onChange={(e) => setAdults(e.target.value)}
              />
            </label>
            <button className="rounded border px-3 py-2 text-sm" onClick={loadQuote} type="button">
              Update quote
            </button>
          </div>
          {quote && (
            <div className="mt-4 rounded bg-neutral-50 p-3 text-sm">
              <div className="flex justify-between">
                <span>Nights</span>
                <span>{quote.nights}</span>
              </div>
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>
                  {quote.currency} {(quote.subtotalMinor / 100).toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Tax</span>
                <span>
                  {quote.currency} {(quote.taxMinor / 100).toFixed(2)}
                </span>
              </div>
              <div className="mt-2 flex justify-between font-semibold">
                <span>Total</span>
                <span>
                  {quote.currency} {(quote.totalMinor / 100).toFixed(2)}
                </span>
              </div>
            </div>
          )}
        </div>
        <div className="rounded-xl border p-4">
          <h2 className="font-medium">Guest details</h2>
          <div className="mt-3 grid gap-3">
            <label className="text-sm">
              Full name
              <input
                className="mt-1 w-full rounded border px-3 py-2"
                value={name}
                onChange={(e) => setName(e.target.value)}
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
              disabled={loading || !name || !checkIn || !checkOut}
              onClick={book}
              type="button"
            >
              {loading ? 'Booking...' : 'Confirm booking'}
            </button>
          </div>
        </div>
      </div>
      {error && (
        <p className="mt-4 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}
    </main>
  );
}
