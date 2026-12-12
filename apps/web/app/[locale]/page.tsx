import { getMessages } from '../lib/i18n';

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const m = getMessages(locale);

  return (
    <main className="hero">
      <p className="eyebrow">{m.brand}</p>
      <h1>{m.tagline}</h1>
      <p className="lede">{m.lede}</p>
      <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
        <a className="cta" href={`/${locale}/search`}>
          {m.browse}
        </a>
        <a
          className="cta"
          href={`/${locale}/bookings/lookup`}
          style={{ background: 'transparent', color: 'inherit', border: '1px solid currentColor' }}
        >
          Look up booking
        </a>
      </div>

      <section id="stays" className="placeholder" aria-labelledby="stays-heading">
        <h2 id="stays-heading">Stays</h2>
        <p>{m.staysPlaceholder}</p>
      </section>

      <section id="about" className="placeholder" aria-labelledby="about-heading">
        <h2 id="about-heading">About</h2>
        <p>Stayhub offers direct booking for home-style apartments and houses across Ghana.</p>
      </section>
    </main>
  );
}
