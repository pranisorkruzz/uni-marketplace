import { redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/auth";
import { isActiveMember } from "@/lib/member-access";
import { SiteWordmark } from "@/components/site-wordmark";
import { SavedListingsPanel } from "@/components/saved-listings-panel";

export default async function SavedListingsPage() {
  const session = await auth();
  if (session?.user.role !== "MEMBER" || !session.user.collegeId) redirect("/login");
  if (!await isActiveMember(session.user.id, session.user.collegeId, session.user.validatedAt)) redirect("/login");
  return <main className="browse-page"><header className="browse-header"><SiteWordmark /><nav aria-label="Marketplace navigation"><Link href="/browse">Browse</Link><Link href="/messages">Inbox</Link><Link href="/my-listings">My Listings</Link></nav></header><section className="management-content saved-listings-content"><p className="section-kicker">YOUR SHORTLIST</p><h1>Saved Listings</h1><p>Keep track of things you may want to come back to.</p><SavedListingsPanel /></section></main>;
}
