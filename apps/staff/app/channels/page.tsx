/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import { useEffect, useState } from 'react';
import { AppShell } from '../components/app-shell';
import { apiRequest } from '../lib/api';
import { useAuth } from '../lib/auth';

export default function ChannelsPage() {
  const { state } = useAuth();
  const token = state?.tokens?.accessToken;
  const [units, setUnits] = useState<any[]>([]);
  const [feeds, setFeeds] = useState<any[]>([]);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [form, setForm] = useState({ unitId: '', direction: 'import', url: '' });

  async function load() {
    if (!token) return;
    try {
      const [u, f] = await Promise.all([
        apiRequest<any[]>('/units', { token }),
        apiRequest<any[]>('/channels/feeds', { token }),
      ]);
      setUnits(Array.isArray(u) ? u : []);
      setFeeds(Array.isArray(f) ? f : []);
      if (Array.isArray(u) && u[0] && !form.unitId) setForm((s) => ({ ...s, unitId: u[0].id }));
    } catch (e: any) {
      setError(e.message);
    }
  }
  useEffect(() => {
    void load();
  }, [token]);

  async function createFeed(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setError('');
    setMsg('');
    try {
      await apiRequest('/channels/feeds', { method: 'POST', token, body: form });
      setMsg('Feed saved.');
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  }
  async function syncFeed(id: string) {
    if (!token) return;
    setError('');
    setMsg('');
    try {
      const r = await apiRequest<any>(`/channels/feeds/${id}/sync`, { method: 'POST', token });
      setMsg(`Synced. Upserted ${r.upserted ?? 0} events.`);
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  return (
    <AppShell>
      <main className="page">
        <p className="eyebrow">P4-04</p>
        <h1>Channels / iCal feeds</h1>
        <p className="sh-text-muted" style={{ marginTop: 8, marginBottom: 24 }}>
          Manage iCal export/import feeds and run manual sync.
        </p>
        {msg && <p style={{ color: 'green', marginBottom: 12 }}>{msg}</p>}
        {error && (
          <p className="sh-error" style={{ marginBottom: 12 }}>
            {error}
          </p>
        )}
        <div className="cards" style={{ alignItems: 'start' }}>
          <section className="card">
            <h2>Add feed</h2>
            <form onSubmit={createFeed} style={{ display: 'grid', gap: 10 }}>
              <label className="sh-label">
                Unit
                <select
                  className="sh-select"
                  value={form.unitId}
                  onChange={(e) => setForm({ ...form, unitId: e.target.value })}
                >
                  {units.map((u: any) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="sh-label">
                Direction
                <select
                  className="sh-select"
                  value={form.direction}
                  onChange={(e) => setForm({ ...form, direction: e.target.value })}
                >
                  <option value="import">import</option>
                  <option value="export">export</option>
                </select>
              </label>
              <label className="sh-label">
                Source URL (for import)
                <input
                  className="sh-input"
                  value={form.url}
                  onChange={(e) => setForm({ ...form, url: e.target.value })}
                  placeholder="https://..."
                />
              </label>
              <button className="sh-button" type="submit" disabled={!form.unitId}>
                Save feed
              </button>
            </form>
          </section>
          <section className="card" style={{ gridColumn: 'span 2' }}>
            <h2>Feeds</h2>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th align="left">Unit</th>
                  <th align="left">Direction</th>
                  <th align="left">URL / Token</th>
                  <th align="left">Last sync</th>
                  <th align="left">Error</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {feeds.map((f: any) => (
                  <tr key={f.id}>
                    <td style={{ padding: '8px 4px' }}>
                      {units.find((u: any) => u.id === f.unit_id)?.name ?? f.unit_id}
                    </td>
                    <td>{f.direction}</td>
                    <td
                      style={{
                        maxWidth: 260,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {f.direction === 'import'
                        ? f.url || '-'
                        : `token: ${f.token?.slice(0, 8)}...`}
                    </td>
                    <td>{f.last_synced_at ? new Date(f.last_synced_at).toLocaleString() : '-'}</td>
                    <td style={{ color: '#b91c1c' }}>{f.last_error || ''}</td>
                    <td>
                      {f.direction === 'import' && (
                        <button className="sh-button" type="button" onClick={() => syncFeed(f.id)}>
                          Sync
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {feeds.length === 0 && (
                  <tr>
                    <td colSpan={6} className="sh-text-muted" style={{ padding: '8px 0' }}>
                      No feeds yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </section>
        </div>
      </main>
    </AppShell>
  );
}
