import Link from "next/link";
import { SiteWordmark } from "@/components/site-wordmark";
import { ListingBrowser } from "@/components/listing-browser";
import { auth } from "@/auth";

export default async function BrowsePage() {
  const session = await auth();
  return (
    <main className="browse-page">
      <header className="browse-header">
        <SiteWordmark />
        <nav aria-label="Marketplace navigation"><Link href="/">Home</Link>{session?.user.role === "MEMBER" ? <><Link href="/messages">Inbox</Link><Link href="/saved-listings">Saved</Link><Link href="/my-listings">My Listings</Link><Link className="button button-small" href="/post-listing">Post Listing</Link></> : session?.user.role === "COLLEGE_ADMIN" ? <Link href="/college-admin">Admin queue</Link> : <Link href="/login">Sign in</Link>}</nav>
      </header>
      <section className="browse-content" aria-labelledby="browse-title">
        <p className="section-kicker">YOUR COLLEGE MARKET</p>
        <div className="browse-heading"><div><h1 id="browse-title">Good finds,<br />close by.</h1><p>Browse what your College community is passing on.</p></div><span aria-hidden="true" className="browse-spark">↗</span></div>
        <ListingBrowser />
      </section>
    </main>
  );
}
