import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import './globals.css';

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://stayhub.example.com';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: 'Stayhub — Stay in Ghana',
    template: '%s | Stayhub',
  },
  description: 'Direct booking for home-style apartments and houses across Ghana.',
  openGraph: {
    title: 'Stayhub — Stay in Ghana',
    description: 'Direct booking for home-style apartments and houses across Ghana.',
    type: 'website',
    siteName: 'Stayhub',
  },
  robots: { index: true, follow: true },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
