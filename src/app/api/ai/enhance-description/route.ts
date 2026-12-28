import { auth } from "@/auth";
import { requireActiveMember } from "@/lib/member-access";
import { enhanceListingDescription } from "@/lib/cloudflare-ai";
import { decrementAiEnhanceUsage, getAiEnhanceUsage, reserveAiEnhanceUsage } from "@/lib/db/queries/ai-usage";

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

  const reservation = await reserveAiEnhanceUsage(member.id);
  if (!reservation)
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
    await decrementAiEnhanceUsage(member.id).catch(() => undefined);
    return Response.json(
      {
        error:
          "Description improvement is temporarily unavailable. Your draft is unchanged.",
      },
      { status: 503 },
    );
  }
  const count = await getAiEnhanceUsage(member.id);
  return Response.json({
    description: improved,
    remainingToday: Math.max(0, 5 - (count ?? 0)),
  });
});
