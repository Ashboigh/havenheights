/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import { useEffect, useState } from 'react';
import { AppShell } from '../components/app-shell';
import { apiRequest } from '../lib/api';
import { useAuth } from '../lib/auth';

export default function SettingsPage() {
  const { state } = useAuth();
  const token = state?.tokens?.accessToken;
  const [settings, setSettings] = useState<any>({ holdMinutes: 30, defaultBookingMode: 'instant' });
  const [policies, setPolicies] = useState<any[]>([]);
  const [taxes, setTaxes] = useState<any[]>([]);
  const [fees, setFees] = useState<any[]>([]);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [policy, setPolicy] = useState({
    name: 'Flexible',
    type: 'flexible',
    rules: '{"refundPercent":100}',
  });
  const [tax, setTax] = useState({ name: 'VAT', rateBps: '1500', inclusive: false, active: true });
  const [fee, setFee] = useState({
    name: 'Cleaning fee',
    type: 'fixed',
    amountMinor: '5000',
    currency: 'GHS',
    active: true,
  });

  async function load() {
    if (!token) return;
    try {
      const [s, p, t, f] = await Promise.all([
        apiRequest<any>('/settings', { token }),
        apiRequest<any[]>('/cancellation-policies', { token }),
        apiRequest<any[]>('/tax-rates', { token }),
        apiRequest<any[]>('/fees', { token }),
      ]);
      setSettings(s || { holdMinutes: 30, defaultBookingMode: 'instant' });
      setPolicies(Array.isArray(p) ? p : []);
      setTaxes(Array.isArray(t) ? t : []);
      setFees(Array.isArray(f) ? f : []);
    } catch (e: any) {
      setError(e.message);
    }
  }
  useEffect(() => {
    void load();
  }, [token]);

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setError('');
    setMsg('');
    try {
      await apiRequest('/settings', {
        method: 'PATCH',
        token,
        body: {
          holdMinutes: Number(settings.holdMinutes),
          defaultBookingMode: settings.defaultBookingMode,
        },
      });
      setMsg('Settings saved.');
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  }
  async function addPolicy(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setError('');
    setMsg('');
    try {
      await apiRequest('/cancellation-policies', {
        method: 'POST',
        token,
        body: { name: policy.name, type: policy.type, rules: JSON.parse(policy.rules || '{}') },
      });
      setMsg('Policy saved.');
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  }
  async function addTax(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setError('');
    setMsg('');
    try {
      await apiRequest('/tax-rates', {
        method: 'POST',
        token,
        body: {
          name: tax.name,
          rateBps: Number(tax.rateBps),
          inclusive: tax.inclusive,
          active: tax.active,
        },
      });
      setMsg('Tax saved.');
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  }
  async function addFee(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setError('');
    setMsg('');
    try {
      await apiRequest('/fees', {
        method: 'POST',
        token,
        body: {
          name: fee.name,
          type: fee.type,
          amountMinor: Number(fee.amountMinor),
          currency: fee.currency,
          active: fee.active,
        },
      });
      setMsg('Fee saved.');
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  return (
    <AppShell>
      <main className="page">
        <p className="eyebrow">P1-44</p>
        <h1>Settings</h1>
        <p className="sh-text-muted" style={{ marginTop: 8, marginBottom: 24 }}>
          Booking defaults, policies, taxes, and fees.
        </p>
        {msg && <p style={{ color: 'green', marginBottom: 12 }}>{msg}</p>}
        {error && (
          <p className="sh-error" style={{ marginBottom: 12 }}>
            {error}
          </p>
        )}
        <div className="cards" style={{ alignItems: 'start' }}>
          <section className="card">
            <h2>Booking defaults</h2>
            <form onSubmit={saveSettings} style={{ display: 'grid', gap: 10 }}>
              <label className="sh-label">
                Hold minutes
                <input
                  className="sh-input"
                  type="number"
                  min="1"
                  value={settings.holdMinutes}
                  onChange={(e) => setSettings({ ...settings, holdMinutes: e.target.value })}
                />
              </label>
              <label className="sh-label">
                Default booking mode
                <select
                  className="sh-select"
                  value={settings.defaultBookingMode}
                  onChange={(e) => setSettings({ ...settings, defaultBookingMode: e.target.value })}
                >
                  <option value="instant">instant</option>
                  <option value="request">request</option>
                </select>
              </label>
              <button className="sh-button" type="submit">
                Save settings
              </button>
            </form>
          </section>
          <section className="card">
            <h2>Cancellation policy</h2>
            <form onSubmit={addPolicy} style={{ display: 'grid', gap: 10 }}>
              <label className="sh-label">
                Name
                <input
                  className="sh-input"
                  value={policy.name}
                  onChange={(e) => setPolicy({ ...policy, name: e.target.value })}
                />
              </label>
              <label className="sh-label">
                Type
                <select
                  className="sh-select"
                  value={policy.type}
                  onChange={(e) => setPolicy({ ...policy, type: e.target.value })}
                >
                  <option value="flexible">flexible</option>
                  <option value="moderate">moderate</option>
                  <option value="strict">strict</option>
                  <option value="non_refundable">non_refundable</option>
                </select>
              </label>
              <label className="sh-label">
                Rules JSON
                <textarea
                  className="sh-input"
                  value={policy.rules}
                  onChange={(e) => setPolicy({ ...policy, rules: e.target.value })}
                />
              </label>
              <button className="sh-button" type="submit">
                Add policy
              </button>
            </form>
            <ul style={{ marginTop: 12, paddingLeft: 18 }}>
              {policies.map((p: any) => (
                <li key={p.id}>
                  {p.name} ({p.type})
                </li>
              ))}
              {policies.length === 0 && <li className="sh-text-muted">No policies yet.</li>}
            </ul>
          </section>
          <section className="card">
            <h2>Taxes</h2>
            <form onSubmit={addTax} style={{ display: 'grid', gap: 10 }}>
              <label className="sh-label">
                Name
                <input
                  className="sh-input"
                  value={tax.name}
                  onChange={(e) => setTax({ ...tax, name: e.target.value })}
                />
              </label>
              <label className="sh-label">
                Rate (bps)
                <input
                  className="sh-input"
                  type="number"
                  min="0"
                  value={tax.rateBps}
                  onChange={(e) => setTax({ ...tax, rateBps: e.target.value })}
                />
              </label>
              <label className="sh-label">
                <input
                  type="checkbox"
                  checked={tax.inclusive}
                  onChange={(e) => setTax({ ...tax, inclusive: e.target.checked })}
                />{' '}
                Inclusive
              </label>
              <button className="sh-button" type="submit">
                Add tax
              </button>
            </form>
            <ul style={{ marginTop: 12, paddingLeft: 18 }}>
              {taxes.map((t: any) => (
                <li key={t.id}>
                  {t.name} — {t.rateBps} bps {t.inclusive ? '(inclusive)' : ''}
                </li>
              ))}
              {taxes.length === 0 && <li className="sh-text-muted">No taxes yet.</li>}
            </ul>
          </section>
          <section className="card">
            <h2>Fees</h2>
            <form onSubmit={addFee} style={{ display: 'grid', gap: 10 }}>
              <label className="sh-label">
                Name
                <input
                  className="sh-input"
                  value={fee.name}
                  onChange={(e) => setFee({ ...fee, name: e.target.value })}
                />
              </label>
              <label className="sh-label">
                Type
                <select
                  className="sh-select"
                  value={fee.type}
                  onChange={(e) => setFee({ ...fee, type: e.target.value })}
                >
                  <option value="fixed">fixed</option>
                  <option value="percent">percent</option>
                  <option value="per_night">per_night</option>
                </select>
              </label>
              <label className="sh-label">
                Amount (minor)
                <input
                  className="sh-input"
                  type="number"
                  min="0"
                  value={fee.amountMinor}
                  onChange={(e) => setFee({ ...fee, amountMinor: e.target.value })}
                />
              </label>
              <label className="sh-label">
                Currency
                <input
                  className="sh-input"
                  value={fee.currency}
                  onChange={(e) => setFee({ ...fee, currency: e.target.value })}
                />
              </label>
              <button className="sh-button" type="submit">
                Add fee
              </button>
            </form>
            <ul style={{ marginTop: 12, paddingLeft: 18 }}>
              {fees.map((f: any) => (
                <li key={f.id}>
                  {f.name} — {f.type} {f.amountMinor} {f.currency}
                </li>
              ))}
              {fees.length === 0 && <li className="sh-text-muted">No fees yet.</li>}
            </ul>
          </section>
        </div>
      </main>
    </AppShell>
  );
}
