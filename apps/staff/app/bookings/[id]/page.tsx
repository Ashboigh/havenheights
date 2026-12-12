/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { AppShell } from '../../components/app-shell';
import { apiRequest } from '../../lib/api';
import { useAuth } from '../../lib/auth';

export default function BookingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { state } = useAuth();
  const token = state?.tokens?.accessToken;
  const [booking, setBooking] = useState<any>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    if (!token || !id) return;
    try {
      setBooking(await apiRequest<any>(`/bookings/${id}`, { token }));
    } catch (e: any) {
      setError(e.message);
    }
  }
  useEffect(() => {
    void load();
  }, [token, id]);

  async function action(path: string, body?: any) {
    if (!token) return;
    setBusy(true);
    setError('');
    try {
      await apiRequest(path, { method: 'POST', token, body });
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
        <p className="eyebrow">Booking</p>
        <h1>{booking?.reference ?? 'Booking detail'}</h1>
        {error && (
          <p className="sh-error" style={{ marginTop: 12 }}>
            {error}
          </p>
        )}
        {booking && (
          <div className="cards" style={{ marginTop: 24 }}>
            <section className="card">
              <h2>Details</h2>
              <div style={{ display: 'grid', gap: 8, fontSize: 14 }}>
                <div>
                  <strong>Status:</strong> {booking.status}
                </div>
                <div>
                  <strong>Guest:</strong> {booking.guestId}
                </div>
                <div>
                  <strong>Check-in:</strong> {booking.checkIn}
                </div>
                <div>
                  <strong>Check-out:</strong> {booking.checkOut}
                </div>
                <div>
                  <strong>Total:</strong> {booking.currency}{' '}
                  {(Number(booking.totalMinor) / 100).toFixed(2)}
                </div>
              </div>
            </section>
            <section className="card">
              <h2>Actions</h2>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  className="sh-button"
                  disabled={busy}
                  onClick={() => action(`/bookings/${id}/confirm`)}
                >
                  Confirm
                </button>
                <button
                  className="sh-button"
                  disabled={busy}
                  onClick={() => action(`/bookings/${id}/cancel`, { reason: 'Cancelled by staff' })}
                >
                  Cancel
                </button>
                <button
                  className="sh-button"
                  disabled={busy}
                  onClick={() => action(`/bookings/${id}/accept`)}
                >
                  Accept request
                </button>
                <button
                  className="sh-button"
                  disabled={busy}
                  onClick={() => action(`/bookings/${id}/decline`, { reason: 'Declined by staff' })}
                >
                  Decline request
                </button>
              </div>
            </section>
          </div>
        )}
      </main>
    </AppShell>
  );
}
