import { redirect } from "next/navigation";
import Link from "next/link";
import { auth, signOut } from "@/auth";
import { PlatformCollegeQueue } from "@/components/platform-college-queue";

export default async function PlatformAdminPage() {
  const session = await auth();
  if (session?.user.role !== "PLATFORM_ADMIN") redirect("/login");
  return <main className="admin-page"><header className="admin-topbar"><Link className="wordmark" href="/">Campus Market</Link><form action={async () => { "use server"; await signOut({ redirectTo: "/login" }); }}><button className="button button-dark button-small">Log out</button></form></header><PlatformCollegeQueue /></main>;
}
