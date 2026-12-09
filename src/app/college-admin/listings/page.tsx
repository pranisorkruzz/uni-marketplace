import { ListingApprovalQueue } from "@/components/listing-management";

export default function CollegeAdminListingsPage() {
  return <section className="admin-queue">
    <p className="section-kicker">LISTING MODERATION</p>
    <h1>Review Listings.</h1>
    <ListingApprovalQueue />
  </section>;
}
