import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';

import '@stayhub/ui/styles.css';
import './globals.css';
import { Providers } from './providers';
import { ServiceWorkerRegister } from './components/sw-register';

export const metadata: Metadata = {
  title: 'Stayhub Staff',
  description: 'Staff workspace for Stayhub.',
  applicationName: 'Stayhub Staff',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Stayhub Staff',
  },
};

export const viewport: Viewport = {
  themeColor: '#1f6a5a',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
