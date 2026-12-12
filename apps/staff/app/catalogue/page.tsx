/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import { useEffect, useState } from 'react';
import { AppShell } from '../components/app-shell';
import { apiRequest } from '../lib/api';
import { useAuth } from '../lib/auth';

export default function CataloguePage() {
  const { state } = useAuth();
  const token = state?.tokens?.accessToken;
  const [properties, setProperties] = useState<any[]>([]);
  const [units, setUnits] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [prop, setProp] = useState({
    companyId: '',
    name: '',
    city: '',
    address: '',
    timezone: 'Africa/Accra',
  });
  const [unit, setUnit] = useState({
    propertyId: '',
    name: '',
    unitType: 'apartment',
    maxGuests: '2',
    baseRateMinor: '10000',
    currency: 'GHS',
    bookingMode: 'instant',
  });
  const [rate, setRate] = useState({
    unitId: '',
    start: '',
    end: '',
    nightlyRateMinor: '10000',
    weekendRateMinor: '',
    minNights: '1',
  });

  async function load() {
    if (!token) return;
    try {
      const [p, u] = await Promise.all([
        apiRequest<any[]>('/properties', { token }),
        apiRequest<any[]>('/units', { token }),
      ]);
      setProperties(Array.isArray(p) ? p : []);
      setUnits(Array.isArray(u) ? u : []);
      if (Array.isArray(p) && p[0]) {
        setProp((f) => ({ ...f, companyId: f.companyId || p[0].companyId || '' }));
        setUnit((f) => ({ ...f, propertyId: f.propertyId || p[0].id || '' }));
      }
      if (Array.isArray(u) && u[0]) setRate((f) => ({ ...f, unitId: f.unitId || u[0].id || '' }));
    } catch (e: any) {
      setError(e.message);
    }
  }
  useEffect(() => {
    void load();
  }, [token]);

  async function createProperty(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setBusy(true);
    setError('');
    try {
      await apiRequest('/properties', { method: 'POST', token, body: { ...prop, country: 'GH' } });
      setProp({
        companyId: prop.companyId,
        name: '',
        city: '',
        address: '',
        timezone: 'Africa/Accra',
      });
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function createUnit(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setBusy(true);
    setError('');
    try {
      await apiRequest('/units', {
        method: 'POST',
        token,
        body: {
          ...unit,
          maxGuests: Number(unit.maxGuests),
          baseRateMinor: Number(unit.baseRateMinor),
          amenities: [],
        },
      });
      setUnit((f) => ({ ...f, name: '' }));
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function createRate(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/units/${rate.unitId}/rate-rules`, {
        method: 'POST',
        token,
        body: {
          start: rate.start,
          end: rate.end,
          nightlyRateMinor: Number(rate.nightlyRateMinor),
          weekendRateMinor: rate.weekendRateMinor ? Number(rate.weekendRateMinor) : undefined,
          minNights: rate.minNights ? Number(rate.minNights) : undefined,
          priority: 0,
        },
      });
      setRate((f) => ({ ...f, start: '', end: '' }));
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
        <p className="eyebrow">Setup</p>
        <h1>Properties, units & rates</h1>
        <p className="sh-text-muted" style={{ marginTop: 8, marginBottom: 24 }}>
          Manage catalog and pricing for Haven Heights.
        </p>
        {error && (
          <p className="sh-error" style={{ marginBottom: 16 }}>
            {error}
          </p>
        )}
        <div className="cards" style={{ alignItems: 'start' }}>
          <section className="card">
            <h2>Create property</h2>
            <form onSubmit={createProperty} style={{ display: 'grid', gap: 10 }}>
              <label className="sh-label">
                Company ID
                <input
                  className="sh-input"
                  value={prop.companyId}
                  onChange={(e) => setProp({ ...prop, companyId: e.target.value })}
                  placeholder="company uuid"
                  required
                />
              </label>
              <label className="sh-label">
                Name
                <input
                  className="sh-input"
                  value={prop.name}
                  onChange={(e) => setProp({ ...prop, name: e.target.value })}
                  required
                />
              </label>
              <label className="sh-label">
                City
                <input
                  className="sh-input"
                  value={prop.city}
                  onChange={(e) => setProp({ ...prop, city: e.target.value })}
                />
              </label>
              <label className="sh-label">
                Address
                <input
                  className="sh-input"
                  value={prop.address}
                  onChange={(e) => setProp({ ...prop, address: e.target.value })}
                />
              </label>
              <button className="sh-button" disabled={busy} type="submit">
                Save property
              </button>
            </form>
          </section>
          <section className="card">
            <h2>Create unit</h2>
            <form onSubmit={createUnit} style={{ display: 'grid', gap: 10 }}>
              <label className="sh-label">
                Property
                <select
                  className="sh-select"
                  value={unit.propertyId}
                  onChange={(e) => setUnit({ ...unit, propertyId: e.target.value })}
                >
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="sh-label">
                Name
                <input
                  className="sh-input"
                  value={unit.name}
                  onChange={(e) => setUnit({ ...unit, name: e.target.value })}
                  required
                />
              </label>
              <label className="sh-label">
                Type
                <input
                  className="sh-input"
                  value={unit.unitType}
                  onChange={(e) => setUnit({ ...unit, unitType: e.target.value })}
                />
              </label>
              <label className="sh-label">
                Max guests
                <input
                  className="sh-input"
                  type="number"
                  min="1"
                  value={unit.maxGuests}
                  onChange={(e) => setUnit({ ...unit, maxGuests: e.target.value })}
                />
              </label>
              <label className="sh-label">
                Base rate (minor)
                <input
                  className="sh-input"
                  type="number"
                  min="0"
                  value={unit.baseRateMinor}
                  onChange={(e) => setUnit({ ...unit, baseRateMinor: e.target.value })}
                />
              </label>
              <label className="sh-label">
                Mode
                <select
                  className="sh-select"
                  value={unit.bookingMode}
                  onChange={(e) => setUnit({ ...unit, bookingMode: e.target.value })}
                >
                  <option value="instant">instant</option>
                  <option value="request">request</option>
                </select>
              </label>
              <button className="sh-button" disabled={busy || !unit.propertyId} type="submit">
                Save unit
              </button>
            </form>
          </section>
          <section className="card">
            <h2>Add rate rule</h2>
            <form onSubmit={createRate} style={{ display: 'grid', gap: 10 }}>
              <label className="sh-label">
                Unit
                <select
                  className="sh-select"
                  value={rate.unitId}
                  onChange={(e) => setRate({ ...rate, unitId: e.target.value })}
                >
                  {units.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="sh-label">
                Start
                <input
                  className="sh-input"
                  type="date"
                  value={rate.start}
                  onChange={(e) => setRate({ ...rate, start: e.target.value })}
                  required
                />
              </label>
              <label className="sh-label">
                End (exclusive)
                <input
                  className="sh-input"
                  type="date"
                  value={rate.end}
                  onChange={(e) => setRate({ ...rate, end: e.target.value })}
                  required
                />
              </label>
              <label className="sh-label">
                Nightly rate (minor)
                <input
                  className="sh-input"
                  type="number"
                  min="0"
                  value={rate.nightlyRateMinor}
                  onChange={(e) => setRate({ ...rate, nightlyRateMinor: e.target.value })}
                  required
                />
              </label>
              <label className="sh-label">
                Weekend rate (minor)
                <input
                  className="sh-input"
                  type="number"
                  min="0"
                  value={rate.weekendRateMinor}
                  onChange={(e) => setRate({ ...rate, weekendRateMinor: e.target.value })}
                />
              </label>
              <button className="sh-button" disabled={busy || !rate.unitId} type="submit">
                Save rate
              </button>
            </form>
          </section>
        </div>
        <div className="cards" style={{ marginTop: 16 }}>
          <section className="card">
            <h2>Properties</h2>
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {properties.map((p) => (
                <li key={p.id}>
                  {p.name} <span className="sh-text-muted">({p.city ?? 'â€”'})</span>
                </li>
              ))}
              {properties.length === 0 && <li className="sh-text-muted">No properties yet.</li>}
            </ul>
          </section>
          <section className="card" style={{ gridColumn: 'span 2' }}>
            <h2>Units</h2>
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {units.map((u) => (
                <li key={u.id}>
                  {u.name} â€” {u.currency} {(Number(u.baseRateMinor) / 100).toFixed(2)}/night, max{' '}
                  {u.maxGuests}, {u.bookingMode}
                </li>
              ))}
              {units.length === 0 && <li className="sh-text-muted">No units yet.</li>}
            </ul>
          </section>
        </div>
      </main>
    </AppShell>
  );
}
