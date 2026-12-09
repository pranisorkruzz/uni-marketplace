import { CollegeSafetyHistory } from "@/components/college-safety-history";

export default async function CollegeAdminSafetyHistoryPage({ params }: PageProps<"/college-admin/safety/[conversationId]">) {
  const { conversationId } = await params;
  return <CollegeSafetyHistory conversationId={conversationId} />;
}
