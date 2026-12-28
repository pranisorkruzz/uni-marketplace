import { auth } from "@/auth";
import { isActiveCollegeAdmin } from "@/lib/college-admin-auth";
import { getCollegeOverview } from "@/lib/db/queries/admin";

export const GET = auth(async (request) => {
  const session = request.auth;
  if (!session) return Response.json({ error: "Sign in to view your College overview." }, { status: 401 });
  if (!await isActiveCollegeAdmin(session)) return Response.json({ error: "Forbidden." }, { status: 403 });
  const overview = await getCollegeOverview(session.user.collegeId!);
  if (!overview) return Response.json({ error: "College not found." }, { status: 404 });
  return Response.json(overview);
});
