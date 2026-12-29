import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { ListingDetail } from "@/components/listing-detail";
import { loadListingDetailPage } from "@/lib/listing-detail-loader";
import { isActiveMember } from "@/lib/member-access";

export default async function ListingPage({ params }: PageProps<"/listings/[id]">) {
  const { id } = await params;
  const session = await auth();
  if (session?.user.role !== "MEMBER" || !session.user.collegeId) redirect("/login");
  if (!await isActiveMember(session.user.id, session.user.collegeId, session.user.validatedAt)) redirect("/login");
  const data = await loadListingDetailPage(id, session.user.id, session.user.collegeId);
  if (!data) notFound();
  return (
    <ListingDetail
      key={id}
      listingId={id}
      initialListing={data.listing}
      initialRelatedListings={data.relatedListings}
    />
  );
}
