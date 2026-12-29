export function PageLoading({ label }: { label: string }) {
  return (
    <main className="browse-page">
      <section className="browse-content" aria-busy="true" aria-live="polite">
        <p className="section-kicker">LOADING</p>
        <p className="listing-status" role="status">{label}</p>
      </section>
    </main>
  );
}
