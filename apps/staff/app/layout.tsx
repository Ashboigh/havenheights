import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import '@stayhub/ui/styles.css';
import './globals.css';

export const metadata: Metadata = {
  title: 'Stayhub Staff',
  description: 'Staff workspace for Stayhub.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
