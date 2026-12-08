import Link from "next/link";
import { redirect } from "next/navigation";
import { auth, signOut } from "@/auth";
import { PlatformAdminNav } from "@/components/platform-admin-nav";

export default async function PlatformAdminLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (session?.user.role !== "PLATFORM_ADMIN") redirect("/login");

  return <div className="admin-page">
    <header className="admin-topbar">
      <Link className="wordmark" href="/">Handover</Link>
      <form action={async () => { "use server"; await signOut({ redirectTo: "/login" }); }}>
        <button className="button button-dark button-small">Log out</button>
      </form>
    </header>
    <PlatformAdminNav />
    {children}
  </div>;
}
