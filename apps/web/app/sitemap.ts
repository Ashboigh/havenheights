import type { MetadataRoute } from 'next';

import { locales } from './lib/i18n';

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://stayhub.example.com';

export default function sitemap(): MetadataRoute.Sitemap {
  return locales.map((locale) => ({
    url: `${siteUrl}/${locale}`,
    changeFrequency: 'weekly',
    priority: 1,
  }));
}
