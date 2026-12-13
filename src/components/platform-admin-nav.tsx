"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const sections = [
  { href: "/platform-admin", label: "Overview" },
  { href: "/platform-admin/colleges", label: "Colleges" },
  { href: "/platform-admin/categories", label: "Categories" },
  { href: "/platform-admin/members", label: "Members" },
  { href: "/platform-admin/listings", label: "Listings" },
];

export function PlatformAdminNav() {
  const pathname = usePathname();
  return (
    <nav className="admin-subnav" aria-label="Platform Admin sections">
      {sections.map(({ href, label }) => {
        const active = pathname === href;
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={active ? "is-active" : undefined}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
