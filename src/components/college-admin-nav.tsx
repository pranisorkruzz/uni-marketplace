"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const sections = [
  { href: "/college-admin", label: "Overview" },
  { href: "/college-admin/colleges", label: "Colleges" },
  { href: "/college-admin/categories", label: "Categories" },
  { href: "/college-admin/members", label: "Members" },
  { href: "/college-admin/safety", label: "Flagged Messages" },
  { href: "/college-admin/listings", label: "Listings" },
];

export function CollegeAdminNav() {
  const pathname = usePathname();
  return <nav className="admin-subnav" aria-label="College Admin sections">
    {sections.map(({ href, label }) => {
      const active = pathname === href || (href === "/college-admin/safety" && pathname.startsWith("/college-admin/safety/"));
      return <Link key={href} href={href} aria-current={active ? "page" : undefined} className={active ? "is-active" : undefined}>{label}</Link>;
    })}
  </nav>;
}
