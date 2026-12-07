import { ListingDetail } from "@/components/listing-detail";

export default async function ListingPage({ params }: PageProps<"/listings/[id]">) {
  const { id } = await params;
  return <ListingDetail key={id} listingId={id} />;
}
