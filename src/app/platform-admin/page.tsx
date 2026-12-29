import Link from "next/link";
import { PlatformOverview } from "@/components/platform-admin-panels";
import { getPlatformOverview } from "@/lib/db/queries/admin";

const sections = [
  { href: "/platform-admin/colleges", title: "College approvals", detail: "Review and manage College applications." },
  { href: "/platform-admin/categories", title: "Categories", detail: "Manage the default Categories used across Colleges." },
  { href: "/platform-admin/members", title: "Member moderation", detail: "Review Member status across Colleges." },
  { href: "/platform-admin/listings", title: "Listing moderation", detail: "Review Listing details and photos across Colleges." },
];

export default async function PlatformAdminPage() {
  const initialOverview = await getPlatformOverview();
  return <>
    <PlatformOverview initialOverview={initialOverview} />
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
