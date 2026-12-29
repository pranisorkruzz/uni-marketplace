import Link from "next/link";
import { SiteWordmark } from "@/components/site-wordmark";
import { ListingBrowser } from "@/components/listing-browser";
import { auth } from "@/auth";
import { getCollegeById } from "@/lib/db/queries/colleges";
import { loadBrowseData } from "@/lib/listing-browse-loader";

export default async function BrowsePage() {
  const session = await auth();
  const collegeId = session?.user.collegeId ?? null;
  const isMember = session?.user.role === "MEMBER" && Boolean(collegeId);
  const [college, initial] = await Promise.all([
    collegeId ? getCollegeById(collegeId) : null,
    isMember
      ? loadBrowseData(new URLSearchParams(), { id: session.user.id, collegeId: collegeId! })
      : null,
  ]);
  const initialData = initial && "data" in initial ? initial.data : undefined;
  const trimmedCollegeName = college?.name.trim();
  const marketKicker = college?.status === "ACTIVE" && trimmedCollegeName
    ? `${trimmedCollegeName} Market`
    : "YOUR COLLEGE MARKET";
  return (
    <main className="browse-page">
      <header className="browse-header">
        <SiteWordmark />
        <nav aria-label="Marketplace navigation"><Link href="/">Home</Link>{session?.user.role === "MEMBER" ? <><Link href="/messages">Inbox</Link><Link href="/saved-listings">Saved</Link><Link href="/my-listings">My Listings</Link><Link className="button button-small" href="/post-listing">Post Listing</Link></> : session?.user.role === "COLLEGE_ADMIN" ? <Link href="/college-admin">Admin queue</Link> : <Link href="/login">Sign in</Link>}</nav>
      </header>
      <section className="browse-content" aria-labelledby="browse-title">
        <p className="section-kicker">{marketKicker}</p>
        <div className="browse-heading"><div><h1 id="browse-title">Good finds,<br />close by.</h1><p>Browse what your College community is passing on.</p></div><span aria-hidden="true" className="browse-spark">↗</span></div>
        <ListingBrowser initialCategories={initialData?.categories} initialListings={initialData?.listings} />
      </section>
    </main>
  );
}
