import Link from "next/link";
import { redirect } from "next/navigation";
import { auth, signOut } from "@/auth";
import { isActiveCollegeAdmin } from "@/lib/college-admin-auth";
import { CollegeAdminNav } from "@/components/college-admin-nav";

export default async function CollegeAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!(await isActiveCollegeAdmin(session))) redirect("/login");

  return (
    <div className="admin-page">
      <header className="admin-topbar">
        <Link className="wordmark" href="/">
          Handover
        </Link>
        <form
          action={async () => {
            "use server";
            await signOut({ redirectTo: "/login" });
          }}
        >
          <button className="button button-dark button-small">Log out</button>
        </form>
      </header>
      <CollegeAdminNav />
      {children}
    </div>
  );
}
