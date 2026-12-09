import { redirect } from "next/navigation";
import Link from "next/link";
import { auth, signOut } from "@/auth";
import { prisma } from "@/lib/prisma";
import { MemberAdminPanel } from "@/components/member-admin-panel";
import { ListingApprovalQueue } from "@/components/listing-management";
import { CollegeCategoryManager } from "@/components/college-category-manager";
import { CollegeSafetyQueue } from "@/components/college-safety-queue";

export default async function CollegeAdminPage() {
  const session = await auth();
  if (session?.user.role !== "COLLEGE_ADMIN" || !session.user.collegeId) redirect("/login");
  const activeUser = await prisma.user.findFirst({
    where: { id: session.user.id, role: "COLLEGE_ADMIN", status: "ACTIVE", collegeId: session.user.collegeId, college: { status: "ACTIVE" } },
    select: { id: true },
  });
  if (!activeUser) redirect("/login");
  return <main className="admin-page">
    <header className="admin-topbar">
      <Link className="wordmark" href="/">Handover</Link>
      <form action={async () => { "use server"; await signOut({ redirectTo: "/login" }); }}>
        <button className="button button-dark button-small">Log out</button>
      </form>
    </header>
    <section className="admin-queue">
      <p className="section-kicker">COLLEGE ADMIN</p>
      <h1>Member approvals.</h1>
      <p>Review account details for Members who belong to your College.</p>
    </section>
    <MemberAdminPanel />
    <section className="admin-queue">
      <p className="section-kicker">LISTING MODERATION</p>
      <h1>Review Listings.</h1>
      <ListingApprovalQueue />
    </section>
    <section className="admin-queue"><CollegeSafetyQueue /></section>
    <CollegeCategoryManager />
  </main>;
}
