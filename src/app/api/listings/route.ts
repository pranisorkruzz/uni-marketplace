import { auth } from "@/auth";
import { loadBrowseData } from "@/lib/listing-browse-loader";
import { requireMember } from "@/lib/member-access";
import { withPerf } from "@/lib/perf";

export const GET = withPerf("GET /api/listings", auth(async (request) => {
  const member = requireMember(request.auth?.user, "Sign in to browse Listings.");
  if (member instanceof Response) return member;

  const result = await loadBrowseData(new URL(request.url).searchParams, member);
  if ("error" in result) return Response.json({ error: result.error }, { status: 400 });
  return Response.json(result.data);
}));
