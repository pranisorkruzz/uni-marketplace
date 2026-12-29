import { redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/auth";
import { isActiveMember } from "@/lib/member-access";
import { PostListingForm } from "@/components/listing-management";

export default async function PostListingPage() {
  const session = await auth();
  if (session?.user.role !== "MEMBER" || !session.user.collegeId) redirect("/login");
  if (!await isActiveMember(session.user.id, session.user.collegeId, session.user.validatedAt)) redirect("/login");
  return <main className="browse-page"><header className="browse-header"><Link className="wordmark" href="/browse">Handover</Link><nav><Link href="/browse">Browse</Link><Link href="/saved-listings">Saved</Link><Link href="/my-listings">My Listings</Link></nav></header><section className="management-content"><p className="section-kicker">SELL TO YOUR COLLEGE</p><h1>Post a Listing.</h1><p>Your Listing will be reviewed by a College Admin before it appears in browse.</p><PostListingForm /></section></main>;
}
