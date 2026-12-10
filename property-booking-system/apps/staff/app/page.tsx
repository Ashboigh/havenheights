export default function StaffHomePage() {
  return (
    <main className="shell">
      <p className="eyebrow">Stayhub Staff</p>
      <h1>Workspace shell</h1>
      <p className="lede">
        Sign-in with 2FA and the operations calendar arrive in Phase 0 and Phase 1.
      </p>
      <div className="cards">
        <section className="card">
          <h2>Today</h2>
          <p>Arrivals, departures and housekeeping will appear here.</p>
        </section>
        <section className="card">
          <h2>Calendar</h2>
          <p>Unit availability across the portfolio.</p>
        </section>
        <section className="card">
          <h2>Bookings</h2>
          <p>Search, create and amend reservations.</p>
        </section>
      </div>
    </main>
  );
}
