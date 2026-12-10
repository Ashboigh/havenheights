export const locales = ['en'] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = 'en';

const messages = {
  en: {
    brand: 'Stayhub',
    tagline: 'Home-style stays in Ghana, booked direct.',
    lede: 'Apartments and houses in Accra and beyond. No platform fees, no middlemen.',
    browse: 'Browse stays',
    staysPlaceholder: 'Property catalogue arrives in Phase 1.',
    nav: { stays: 'Stays', about: 'About', contact: 'Contact' },
    footer: {
      rights: '© Stayhub. All rights reserved.',
      note: 'Direct bookings for home-style stays in Ghana.',
    },
    seo: {
      title: 'Stayhub — Stay in Ghana',
      description: 'Direct booking for home-style apartments and houses across Ghana.',
    },
  },
} as const;

export type Messages = (typeof messages)['en'];

export function getMessages(locale: string): Messages {
  if (locale in messages) return messages[locale as Locale];
  return messages[defaultLocale];
}

export function isLocale(value: string): value is Locale {
  return (locales as readonly string[]).includes(value);
}
