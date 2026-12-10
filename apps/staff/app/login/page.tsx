'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';

import { Button, Field, Heading, Input, MutedText } from '@stayhub/ui';

import { ApiRequestError } from '../lib/api';
import { useAuth } from '../lib/auth';

function LoginForm() {
  const router = useRouter();
  const search = useSearchParams();
  const { state, loading, login, verifyTwoFactor } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const step = search.get('step') === '2fa' || state?.twoFactorRequired ? '2fa' : 'password';

  useEffect(() => {
    if (!loading && state && !state.twoFactorRequired) {
      router.replace('/');
    }
  }, [loading, state, router]);

  async function onLogin(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(email, password);
      router.replace('/');
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  }

  async function onVerify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await verifyTwoFactor(code.trim());
      router.replace('/');
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Verification failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="shell" style={{ maxWidth: 480 }}>
      <p className="eyebrow">Stayhub Staff</p>
      <Heading level={1}>{step === '2fa' ? 'Two-factor verification' : 'Sign in'}</Heading>
      <MutedText style={{ marginTop: 8, marginBottom: 24 }}>
        {step === '2fa'
          ? 'Enter the 6-digit code from your authenticator app, or a recovery code.'
          : 'Use your staff account to access the workspace.'}
      </MutedText>

      {step === '2fa' ? (
        <form onSubmit={onVerify} className="card" aria-label="Two-factor form">
          <Field label="Authentication code" htmlFor="code" error={error ?? undefined}>
            <Input
              id="code"
              name="code"
              autoComplete="one-time-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="123456 or recovery code"
              required
            />
          </Field>
          <Button type="submit" disabled={busy}>
            {busy ? 'Verifying…' : 'Verify'}
          </Button>
        </form>
      ) : (
        <form onSubmit={onLogin} className="card" aria-label="Sign in form">
          <Field label="Email" htmlFor="email">
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </Field>
          <Field label="Password" htmlFor="password" error={error ?? undefined}>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </Field>
          <Button type="submit" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </Button>
        </form>
      )}
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="shell">
          <p className="sh-text-muted">Loading…</p>
        </main>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
