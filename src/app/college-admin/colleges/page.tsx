import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { CollegeAdminsPanel } from "@/components/college-admin-panels";

export default async function CollegeAdminCollegesPage() {
  const session = await auth();
  const collegeId = session?.user.collegeId;
  if (!collegeId) redirect("/login");
  const college = await prisma.college.findUnique({
    where: { id: collegeId },
    select: {
      name: true,
      city: true,
      slug: true,
      status: true,
      createdAt: true,
    },
  });
  if (!college) redirect("/login");
  return (
    <>
      <section className="admin-queue admin-college-profile">
        <p className="section-kicker">YOUR COLLEGE</p>
        <div className="admin-queue-heading">
          <div>
            <h1>{college.name}</h1>
            <p>
              {college.city} ·{" "}
              <span
                className={`status-pill status-${college.status.toLowerCase()}`}
              >
                {college.status}
              </span>
            </p>
          </div>
        </div>
        <dl className="college-profile-details">
          <div>
            <dt>College slug</dt>
            <dd>{college.slug}</dd>
          </div>
          <div>
            <dt>Registered</dt>
            <dd>
              {college.createdAt.toLocaleDateString("en", {
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
            </dd>
          </div>
        </dl>
      </section>
      <CollegeAdminsPanel />
    </>
  );
}
