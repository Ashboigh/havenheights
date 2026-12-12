'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';

import { Button } from '@stayhub/ui';

import { useAuth } from '../lib/auth';

interface NavItem {
  href: string;
  label: string;
  permission?: string;
}

const NAV_ITEMS: NavItem[] = [
  { href: '/', label: 'Today' },
  { href: '/bookings', label: 'Bookings', permission: 'booking:read' },
  { href: '/calendar', label: 'Calendar', permission: 'booking:read' },
  { href: '/housekeeping', label: 'Housekeeping', permission: 'housekeeping:read' },
  { href: '/reports', label: 'Reports', permission: 'report:operational' },
  { href: '/settings', label: 'Settings', permission: 'user:manage' },
  { href: '/channels', label: 'Channels', permission: 'booking:manage' },
  { href: '/catalogue', label: 'Catalogue' },
];

const PROPERTY_KEY = 'HavenHeightsApartments.staff.property';

export function AppShell({ children }: { children: ReactNode }) {
  const { state, loading, logout, refreshMe } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [property, setProperty] = useState('all');

  useEffect(() => {
    const stored = window.localStorage.getItem(PROPERTY_KEY);
    if (stored) setProperty(stored);
  }, []);

  useEffect(() => {
    if (!loading && !state) router.replace('/login');
    if (!loading && state?.twoFactorRequired) router.replace('/login?step=2fa');
  }, [loading, state, router]);

  if (loading) {
    return (
      <main className="shell">
        <p className="sh-text-muted">Loading sessionâ€¦</p>
      </main>
    );
  }

  if (!state || state.twoFactorRequired) return null;

  const permissions = new Set(state.permissions ?? []);
  const can = (permission: string) => permissions.has('*') || permissions.has(permission);
  const items = NAV_ITEMS.filter((item) => !item.permission || can(item.permission));

  return (
    <div className="staff-layout">
      <aside className="staff-sidebar">
        <div>
          <p className="eyebrow" style={{ marginBottom: 4 }}>
            HavenHeightsApartments
          </p>
          <p style={{ margin: 0, fontWeight: 700 }}>Staff workspace</p>
        </div>

        <label className="staff-property">
          <span className="sh-label">Property</span>
          <select
            className="sh-select"
            value={property}
            onChange={(e) => {
              setProperty(e.target.value);
              window.localStorage.setItem(PROPERTY_KEY, e.target.value);
            }}
            aria-label="Property switcher"
          >
            <option value="all">All properties</option>
          </select>
        </label>

        <nav aria-label="Primary navigation" className="staff-nav">
          {items.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`staff-nav-link${active ? ' active' : ''}`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="staff-user">
          <p style={{ margin: 0, fontSize: '0.9rem', fontWeight: 600 }}>{state.user.name}</p>
          <p className="sh-text-muted" style={{ margin: '0.15rem 0 0.75rem' }}>
            {state.user.email ?? state.user.id}
          </p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                void refreshMe();
              }}
            >
              Refresh
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                void logout().then(() => router.replace('/login'));
              }}
            >
              Sign out
            </Button>
          </div>
        </div>
      </aside>
      <div className="staff-main">{children}</div>
    </div>
  );
}
