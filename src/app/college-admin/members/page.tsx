import { CollegeSafetyQueue } from "@/components/college-safety-queue";
import { MemberAdminPanel } from "@/components/member-admin-panel";

export default function CollegeAdminMembersPage() {
  return <>
    <section className="admin-queue">
      <p className="section-kicker">COLLEGE MEMBERS</p>
      <h1>Member approvals.</h1>
      <p>Review account details for Members who belong to your College.</p>
      <MemberAdminPanel />
    </section>
    <section className="admin-queue"><CollegeSafetyQueue /></section>
  </>;
}
