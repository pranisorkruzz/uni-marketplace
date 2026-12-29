import { redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/auth";
import { isActiveMember } from "@/lib/member-access";
import { MyListingsPanel } from "@/components/listing-management";
import { SiteWordmark } from "@/components/site-wordmark";

export default async function MyListingsPage() {
  const session = await auth();
  if (session?.user.role !== "MEMBER" || !session.user.collegeId) redirect("/login");
  if (!await isActiveMember(session.user.id, session.user.collegeId, session.user.validatedAt)) redirect("/login");
  return <main className="browse-page"><header className="browse-header"><SiteWordmark /><nav><Link href="/browse">Browse</Link><Link href="/saved-listings">Saved</Link><Link href="/messages">Inbox</Link></nav></header><section className="management-content"><div className="management-heading"><div><p className="section-kicker">YOUR SELLING DASHBOARD</p><h1>My Listings</h1></div><Link className="button button-small" href="/post-listing">+ Post Listing</Link></div><MyListingsPanel /></section></main>;
}
