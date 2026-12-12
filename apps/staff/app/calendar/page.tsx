/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import { useState } from 'react';
import { AppShell } from '../components/app-shell';
import { useAuth } from '../lib/auth';

export default function CalendarPage() {
  const { state } = useAuth();
  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const [guests, setGuests] = useState('1');
  const [rows, setRows] = useState<any[]>([]);
  const [error, setError] = useState('');

  async function search(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const tenantId = (state?.user as any)?.tenant_id ?? '';
      // use public availability endpoint for simplicity
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:3001/v1'}/availability?tenantId=${encodeURIComponent(tenantId)}&checkIn=${checkIn}&checkOut=${checkOut}&guests=${guests}`,
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? 'Failed');
      setRows(Array.isArray(data) ? data : []);
    } catch (e: any) {
      setError(e.message);
    }
  }

  return (
    <AppShell>
      <main className="page">
        <p className="eyebrow">Inventory</p>
        <h1>Availability</h1>
        <p className="sh-text-muted" style={{ marginTop: 8, marginBottom: 24 }}>
          Check which units are free for a date range.
        </p>
        <form
          onSubmit={search}
          className="card"
          style={{ display: 'grid', gap: 10, maxWidth: 720 }}
        >
          <div
            style={{
              display: 'grid',
              gap: 10,
              gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))',
            }}
          >
            <label className="sh-label">
              Check-in
              <input
                className="sh-input"
                type="date"
                value={checkIn}
                onChange={(e) => setCheckIn(e.target.value)}
                required
              />
            </label>
            <label className="sh-label">
              Check-out
              <input
                className="sh-input"
                type="date"
                value={checkOut}
                onChange={(e) => setCheckOut(e.target.value)}
                required
              />
            </label>
            <label className="sh-label">
              Guests
              <input
                className="sh-input"
                type="number"
                min="1"
                value={guests}
                onChange={(e) => setGuests(e.target.value)}
              />
            </label>
          </div>
          <button className="sh-button" type="submit">
            Check availability
          </button>
        </form>
        {error && (
          <p className="sh-error" style={{ marginTop: 12 }}>
            {error}
          </p>
        )}
        <section className="card" style={{ marginTop: 16 }}>
          <h2>Available units</h2>
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {rows.map((r: any) => (
              <li key={r.id}>
                {r.name} â€” {r.currency} {(Number(r.baseRateMinor) / 100).toFixed(2)}/night (max{' '}
                {r.maxGuests})
              </li>
            ))}
            {rows.length === 0 && <li className="sh-text-muted">No results yet.</li>}
          </ul>
        </section>
      </main>
    </AppShell>
  );
}
