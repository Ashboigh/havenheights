/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import { useEffect, useState } from 'react';
import { AppShell } from '../components/app-shell';
import { apiRequest } from '../lib/api';
import { useAuth } from '../lib/auth';

export default function BookingsPage() {
  const { state } = useAuth();
  const token = state?.tokens?.accessToken;
  const [bookings, setBookings] = useState<any[]>([]);
  const [units, setUnits] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    unitId: '',
    guestName: '',
    guestEmail: '',
    checkIn: '',
    checkOut: '',
    adults: '2',
  });
  const [busy, setBusy] = useState(false);

  async function load() {
    if (!token) return;
    try {
      const [b, u] = await Promise.all([
        apiRequest<any[]>('/bookings', { token }),
        apiRequest<any[]>('/units', { token }),
      ]);
      setBookings(Array.isArray(b) ? b : []);
      setUnits(Array.isArray(u) ? u : []);
      if (!form.unitId && Array.isArray(u) && u[0]) setForm((f) => ({ ...f, unitId: u[0].id }));
    } catch (e: any) {
      setError(e.message);
    }
  }
  useEffect(() => {
    void load();
  }, [token]);

  async function createBooking(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setBusy(true);
    setError('');
    try {
      await apiRequest('/bookings', {
        method: 'POST',
        token,
        body: { ...form, adults: Number(form.adults), children: 0, source: 'staff' },
      });
      setForm((f) => ({ ...f, guestName: '', guestEmail: '' }));
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell>
      <main className="page">
        <p className="eyebrow">Operations</p>
        <h1>Bookings</h1>
        <p className="sh-text-muted" style={{ marginTop: 8, marginBottom: 24 }}>
          Create and review bookings.
        </p>
        {error && (
          <p className="sh-error" style={{ marginBottom: 16 }}>
            {error}
          </p>
        )}
        <div className="cards" style={{ alignItems: 'start' }}>
          <section className="card">
            <h2>Manual booking</h2>
            <form onSubmit={createBooking} style={{ display: 'grid', gap: 10 }}>
              <label className="sh-label">
                Unit
                <select
                  className="sh-select"
                  value={form.unitId}
                  onChange={(e) => setForm({ ...form, unitId: e.target.value })}
                >
                  {units.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="sh-label">
                Guest name
                <input
                  className="sh-input"
                  value={form.guestName}
                  onChange={(e) => setForm({ ...form, guestName: e.target.value })}
                  required
                />
              </label>
              <label className="sh-label">
                Guest email
                <input
                  className="sh-input"
                  type="email"
                  value={form.guestEmail}
                  onChange={(e) => setForm({ ...form, guestEmail: e.target.value })}
                />
              </label>
              <label className="sh-label">
                Check-in
                <input
                  className="sh-input"
                  type="date"
                  value={form.checkIn}
                  onChange={(e) => setForm({ ...form, checkIn: e.target.value })}
                  required
                />
              </label>
              <label className="sh-label">
                Check-out
                <input
                  className="sh-input"
                  type="date"
                  value={form.checkOut}
                  onChange={(e) => setForm({ ...form, checkOut: e.target.value })}
                  required
                />
              </label>
              <label className="sh-label">
                Adults
                <input
                  className="sh-input"
                  type="number"
                  min="1"
                  value={form.adults}
                  onChange={(e) => setForm({ ...form, adults: e.target.value })}
                />
              </label>
              <button className="sh-button" disabled={busy || !form.unitId} type="submit">
                {busy ? 'Creating...' : 'Create booking'}
              </button>
            </form>
          </section>
          <section className="card" style={{ gridColumn: 'span 2' }}>
            <h2>Recent bookings</h2>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                <thead>
                  <tr>
                    <th align="left">Ref</th>
                    <th align="left">Guest</th>
                    <th align="left">Check-in</th>
                    <th align="left">Check-out</th>
                    <th align="left">Status</th>
                    <th align="right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {bookings.map((b: any) => (
                    <tr key={b.id}>
                      <td style={{ padding: '8px 4px' }}>
                        <a href={`/bookings/${b.id}`}>{b.reference}</a>
                      </td>
                      <td>{b.guest_name}</td>
                      <td>{b.check_in}</td>
                      <td>{b.check_out}</td>
                      <td>{b.status}</td>
                      <td align="right">
                        {b.currency} {(Number(b.total_minor) / 100).toFixed(2)}
                      </td>
                    </tr>
                  ))}
                  {bookings.length === 0 && (
                    <tr>
                      <td colSpan={6} style={{ padding: '12px 4px' }} className="sh-text-muted">
                        No bookings yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </main>
    </AppShell>
  );
}
