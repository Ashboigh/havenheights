import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { getMessages, locales } from '../lib/i18n';

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const m = getMessages(locale);
  return {
    title: m.seo.title,
    description: m.seo.description,
    openGraph: {
      title: m.seo.title,
      description: m.seo.description,
      type: 'website',
      siteName: m.brand,
    },
  };
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const m = getMessages(locale);

  return (
    <>
      <header className="site-header">
        <div className="site-header-inner">
          <a className="brand" href={`/${locale}`}>
            {m.brand}
          </a>
          <nav aria-label="Primary" className="site-nav">
            <a href={`/${locale}#stays`}>{m.nav.stays}</a>
            <a href={`/${locale}#about`}>{m.nav.about}</a>
            <a href={`/${locale}#contact`}>{m.nav.contact}</a>
          </nav>
        </div>
      </header>
      <div className="site-main">{children}</div>
      <footer className="site-footer" id="contact">
        <div className="site-footer-inner">
          <p className="footer-brand">{m.brand}</p>
          <p>{m.footer.note}</p>
          <p className="footer-rights">{m.footer.rights}</p>
        </div>
      </footer>
    </>
  );
}
