/* eslint-disable @typescript-eslint/no-explicit-any */
export const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:3001/v1';
export const TENANT_ID =
  process.env.NEXT_PUBLIC_TENANT_ID ?? '01900000-0000-7000-8000-000000000001';

type ApiInit = Omit<RequestInit, 'body'> & { body?: unknown };

export async function api<T>(path: string, init?: ApiInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: { 'content-type': 'application/json', ...(init?.headers || {}) },
    body: init?.body === undefined ? undefined : JSON.stringify(init.body),
    cache: 'no-store',
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok)
    throw new Error(
      (data as any)?.error?.message ?? (data as any)?.message ?? `Request failed (${res.status})`,
    );
  return data as T;
}
