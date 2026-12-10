'use client';

import { Heading, MutedText } from '@stayhub/ui';

import { AppShell } from './components/app-shell';
import { useAuth } from './lib/auth';

export default function StaffHomePage() {
  const { state } = useAuth();

  return (
    <AppShell>
      <main className="page">
        <p className="eyebrow">Today</p>
        <Heading level={1}>Welcome{state?.user.name ? `, ${state.user.name}` : ''}</Heading>
        <MutedText style={{ marginTop: 8, marginBottom: 24 }}>
          Operations overview for your assigned properties.
        </MutedText>

        <div className="cards">
          <section className="card">
            <h2>Arrivals</h2>
            <p>Arrivals and check-ins will appear here in Phase 1.</p>
          </section>
          <section className="card">
            <h2>Departures</h2>
            <p>Departures and check-outs will appear here in Phase 1.</p>
          </section>
          <section className="card">
            <h2>Housekeeping</h2>
            <p>Room status and tasks will appear here in Phase 4.</p>
          </section>
        </div>
      </main>
    </AppShell>
  );
}
