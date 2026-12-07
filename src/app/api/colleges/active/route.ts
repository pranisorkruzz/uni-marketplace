import { prisma } from "@/lib/prisma";

export async function GET() {
  const colleges = await prisma.college.findMany({
    where: { status: "ACTIVE" }, orderBy: { name: "asc" }, select: { id: true, name: true, city: true },
  });
  return Response.json({ colleges });
}
