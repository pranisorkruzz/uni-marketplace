import { listActiveColleges } from "@/lib/db/queries/colleges";

export async function GET() {
  const colleges = await listActiveColleges();
  return Response.json({ colleges });
}
