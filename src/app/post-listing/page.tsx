import { redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { PostListingForm } from "@/components/listing-management";

export default async function PostListingPage() {
  const session = await auth();
  if (session?.user.role !== "MEMBER" || !session.user.collegeId) redirect("/login");
  const member = await prisma.user.findFirst({ where: { id: session.user.id, role: "MEMBER", status: "ACTIVE", collegeId: session.user.collegeId, college: { status: "ACTIVE" } }, select: { id: true } });
  if (!member) redirect("/login");
  return <main className="browse-page"><header className="browse-header"><Link className="wordmark" href="/browse">Campus Market</Link><nav><Link href="/browse">Browse</Link><Link href="/my-listings">My Listings</Link></nav></header><section className="management-content"><p className="section-kicker">SELL TO YOUR COLLEGE</p><h1>Post a Listing.</h1><p>Your Listing will be reviewed by a College Admin before it appears in browse.</p><PostListingForm /></section></main>;
}
