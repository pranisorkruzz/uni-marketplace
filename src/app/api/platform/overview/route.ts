import { auth } from "@/auth";
import { getPlatformOverview } from "@/lib/db/queries/admin";

export const GET = auth(async (request) => {
  if (request.auth?.user.role !== "PLATFORM_ADMIN") return Response.json({ error: "Forbidden." }, { status: 403 });
  return Response.json(await getPlatformOverview());
});
