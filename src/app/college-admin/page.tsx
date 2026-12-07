import { redirect } from "next/navigation";
import Link from "next/link";
import { auth, signOut } from "@/auth";
import { prisma } from "@/lib/prisma";

export default async function CollegeAdminPage() {
  const session = await auth();
  if (session?.user.role !== "COLLEGE_ADMIN" || !session.user.collegeId) redirect("/login");
  const activeUser = await prisma.user.findFirst({
    where: { id: session.user.id, role: "COLLEGE_ADMIN", status: "ACTIVE", collegeId: session.user.collegeId, college: { status: "ACTIVE" } },
    select: { id: true },
  });
  if (!activeUser) redirect("/login");
  return <main className="admin-page"><header className="admin-topbar"><Link className="wordmark" href="/">Campus Market</Link><form action={async () => { "use server"; await signOut({ redirectTo: "/login" }); }}><button className="button button-dark button-small">Log out</button></form></header><section className="admin-queue"><p className="section-kicker">COLLEGE ADMIN</p><h1>College access approved.</h1><p>Your campus admin workspace is ready. Marketplace moderation tools will appear here as they are added.</p></section></main>;
}
