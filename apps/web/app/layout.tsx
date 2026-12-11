import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import './globals.css';

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://havenheightsapartments.com';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: 'HavenHeightsApartments - Stay in Ghana',
    template: '%s | HavenHeightsApartments',
  },
  description: 'Direct booking for home-style apartments and houses across Ghana.',
  openGraph: {
    title: 'HavenHeightsApartments - Stay in Ghana',
    description: 'Direct booking for home-style apartments and houses across Ghana.',
    type: 'website',
    siteName: 'HavenHeightsApartments',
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
