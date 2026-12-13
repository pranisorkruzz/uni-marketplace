import Link from "next/link";
import { SiteWordmark } from "@/components/site-wordmark";

export default async function CollegePendingPage({
  searchParams,
}: {
  searchParams: Promise<{ college?: string }>;
}) {
  const { college } = await searchParams;
  return (
    <main className="status-page">
      <SiteWordmark />
      <section className="status-card">
        <span className="status-icon" aria-hidden="true">
          ✓
        </span>
        <p className="section-kicker">APPLICATION RECEIVED</p>
        <h1>You’re on the board.</h1>
        <p>
          We’ve received the request for{" "}
          <strong>{college || "your College"}</strong>. A Platform Admin will
          review the College and its initial College Admin account.
        </p>
        <div className="status-label">
          <span className="signal-dot" /> PENDING REVIEW
        </div>
        <Link className="button button-dark" href="/">
          Back to Handover <span aria-hidden="true">↗</span>
        </Link>
      </section>
      <p className="status-footnote">
        Your College Admin account will be ready after approval.
      </p>
    </main>
  );
}
