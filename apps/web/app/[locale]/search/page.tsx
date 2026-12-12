/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, TENANT_ID } from '../../lib/api';

type Unit = {
  id: string;
  name: string;
  propertyId: string;
  maxGuests: number;
  baseRateMinor: number;
  currency: string;
  bookingMode: string;
  status?: string;
  unitType?: string;
};

export default function SearchPage() {
  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const [guests, setGuests] = useState('2');
  const [results, setResults] = useState<Unit[]>([]);
  const [allUnits, setAllUnits] = useState<Unit[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api<Unit[]>(`/public/units?tenantId=${encodeURIComponent(TENANT_ID)}`)
      .then(setAllUnits)
      .catch(() => {});
  }, []);

  async function search(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const data = await api<Unit[]>(
        `/availability?tenantId=${encodeURIComponent(TENANT_ID)}&checkIn=${checkIn}&checkOut=${checkOut}&guests=${guests}`,
      );
      setResults(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  const list = results.length > 0 || (checkIn && checkOut) ? results : allUnits;

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="text-3xl font-semibold">Find your stay</h1>
      <p className="mt-2 text-sm text-neutral-600">
        Browse available units or search by dates and guests.
      </p>
      <form onSubmit={search} className="mt-6 grid gap-3 rounded-xl border p-4 sm:grid-cols-4">
        <label className="text-sm">
          Check-in
          <input
            className="mt-1 w-full rounded border px-3 py-2"
            type="date"
            value={checkIn}
            onChange={(e) => setCheckIn(e.target.value)}
            required
          />
        </label>
        <label className="text-sm">
          Check-out
          <input
            className="mt-1 w-full rounded border px-3 py-2"
            type="date"
            value={checkOut}
            onChange={(e) => setCheckOut(e.target.value)}
            required
          />
        </label>
        <label className="text-sm">
          Guests
          <input
            className="mt-1 w-full rounded border px-3 py-2"
            type="number"
            min="1"
            value={guests}
            onChange={(e) => setGuests(e.target.value)}
          />
        </label>
        <button
          className="mt-6 rounded bg-black px-4 py-2 text-white disabled:opacity-50"
          disabled={loading}
        >
          {loading ? 'Searching...' : 'Search availability'}
        </button>
      </form>
      {error && (
        <p className="mt-4 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}
      <h2 className="mt-8 text-xl font-semibold">
        {results.length > 0 || (checkIn && checkOut) ? 'Available units' : 'All units'}
      </h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {list.map((u) => (
          <div key={u.id} className="rounded-xl border p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-medium">{u.name}</h3>
                <p className="text-sm text-neutral-600">
                  {u.unitType ?? 'Unit'} Â· Up to {u.maxGuests} guests Â· {u.bookingMode}
                </p>
              </div>
              <div className="text-right">
                <div className="font-semibold">
                  {u.currency} {(Number(u.baseRateMinor) / 100).toFixed(2)}
                </div>
                <div className="text-xs text-neutral-500">from / night</div>
              </div>
            </div>
            <Link
              className="mt-4 inline-block rounded border px-3 py-2 text-sm"
              href={`/en/units/${u.id}?checkIn=${checkIn}&checkOut=${checkOut}&guests=${guests}`}
            >
              View & book
            </Link>
          </div>
        ))}
        {!loading && list.length === 0 && (
          <p className="text-sm text-neutral-600">No units to show yet.</p>
        )}
      </div>
    </main>
  );
}
