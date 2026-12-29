import Link from "next/link";
import { CollegeAdminOverview } from "@/components/college-admin-panels";
import { auth } from "@/auth";
import { getCollegeOverview } from "@/lib/db/queries/admin";
import { redirect } from "next/navigation";

const sections = [
  { href: "/college-admin/colleges", title: "College profile", detail: "View your College details and manage co-admin access." },
  { href: "/college-admin/categories", title: "Categories", detail: "Manage the custom Categories used by your College." },
  { href: "/college-admin/members", title: "Members and safety", detail: "Review Member accounts and flagged conversations." },
  { href: "/college-admin/listings", title: "Listings", detail: "Approve, reject, and moderate Listings from your College." },
];

export default async function CollegeAdminPage() {
  const session = await auth();
  if (!session?.user.collegeId) redirect("/login");
  const initialOverview = await getCollegeOverview(session.user.collegeId);
  return <>
    <CollegeAdminOverview initialOverview={initialOverview ?? undefined} />
    <section className="admin-queue platform-admin-shortcuts">
      <div className="admin-queue-heading"><div><p className="section-kicker">ADMIN SECTIONS</p><h2>Go to a section</h2></div></div>
      <div className="admin-section-links">
        {sections.map((section) => <Link className="admin-section-link" href={section.href} key={section.href}>
          <span>{section.title}</span><p>{section.detail}</p><span className="admin-section-arrow" aria-hidden="true">→</span>
        </Link>)}
      </div>
    </section>
  </>;
}
