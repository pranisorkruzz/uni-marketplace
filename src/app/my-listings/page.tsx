import { redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/auth";
import { isActiveMember } from "@/lib/member-access";
import { MyListingsPanel } from "@/components/listing-management";

export default async function MyListingsPage() {
  const session = await auth();
  if (session?.user.role !== "MEMBER" || !session.user.collegeId) redirect("/login");
  if (!await isActiveMember(session.user.id, session.user.collegeId)) redirect("/login");
  return <main className="browse-page"><header className="browse-header"><Link className="wordmark" href="/browse">Campus Market</Link><nav><Link href="/browse">Browse</Link><Link className="button button-small" href="/post-listing">Post Listing</Link></nav></header><section className="management-content"><p className="section-kicker">YOUR SELLING DASHBOARD</p><h1>My Listings.</h1><MyListingsPanel /></section></main>;
}
