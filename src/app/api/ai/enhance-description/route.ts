import { auth } from "@/auth";
import { requireActiveMember } from "@/lib/member-access";
import { enhanceListingDescription } from "@/lib/cloudflare-ai";
import { prisma } from "@/lib/prisma";

export const POST = auth(async (request) => {
  const member = await requireActiveMember(
    request.auth?.user,
    "Sign in to enhance a description.",
  );
  if (member instanceof Response) return member;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "Enter a title, category, and description." },
      { status: 400 },
    );
  }
  if (
    !body ||
    typeof body !== "object" ||
    !("title" in body) ||
    typeof body.title !== "string" ||
    !body.title.trim() ||
    body.title.length > 120 ||
    !("category" in body) ||
    typeof body.category !== "string" ||
    body.category.length > 60 ||
    !("description" in body) ||
    typeof body.description !== "string" ||
    body.description.trim().length < 3 ||
    body.description.length > 5000
  )
    return Response.json(
      {
        error:
          "Enter a title, category, and description under 5,000 characters.",
      },
      { status: 400 },
    );

  const reservation = await prisma.$queryRaw<Array<{ count: number }>>`
    INSERT INTO "AiEnhanceUsage" ("id", "userId", "usageDate", "count")
    VALUES (${crypto.randomUUID()}, ${member.id}, CURRENT_DATE, 1)
    ON CONFLICT ("userId", "usageDate") DO UPDATE SET "count" = "AiEnhanceUsage"."count" + 1
    WHERE "AiEnhanceUsage"."count" < 5
    RETURNING "count"`;
  if (!reservation.length)
    return Response.json(
      {
        error:
          "You have used all 5 description improvements for today. Try again tomorrow.",
      },
      { status: 429 },
    );
  const improved = await enhanceListingDescription(
    body.title.trim(),
    body.category.trim(),
    body.description.trim(),
  );
  if (!improved) {
    await prisma.aiEnhanceUsage
      .update({
        where: {
          userId_usageDate: {
            userId: member.id,
            usageDate: new Date(
              `${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`,
            ),
          },
        },
        data: { count: { decrement: 1 } },
      })
      .catch(() => undefined);
    return Response.json(
      {
        error:
          "Description improvement is temporarily unavailable. Your draft is unchanged.",
      },
      { status: 503 },
    );
  }
  const row = await prisma.aiEnhanceUsage.findUnique({
    where: {
      userId_usageDate: {
        userId: member.id,
        usageDate: new Date(
          `${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`,
        ),
      },
    },
    select: { count: true },
  });
  return Response.json({
    description: improved,
    remainingToday: Math.max(0, 5 - (row?.count ?? 0)),
  });
});
