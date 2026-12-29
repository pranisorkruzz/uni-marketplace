import { auth } from "@/auth";
import { isActiveCollegeAdmin } from "@/lib/member-access";
import {
  countSafetyMessagesByCategory,
  findCollegeSafetyConversation,
  findSafetyReviewConversation,
  listCollegeSafetyQueue,
  moderateConversationSafety,
} from "@/lib/db/queries/conversations";
import { MESSAGE_SAFETY_CATEGORIES, type MessageSafetyCategory } from "@/types/db";

export const GET = auth(async (request) => {
  const session = request.auth;
  if (!await isActiveCollegeAdmin(session)) return Response.json({ error: "Forbidden." }, { status: 403 });
  const params = new URL(request.url).searchParams;
  const conversationId = params.get("conversationId");
  const categoryParam = params.get("category") ?? "ALL";
  if (categoryParam !== "ALL" && !MESSAGE_SAFETY_CATEGORIES.includes(categoryParam as MessageSafetyCategory)) return Response.json({ error: "Unknown safety category." }, { status: 400 });
  const collegeId = session!.user.collegeId!;
  const category = categoryParam === "ALL" ? null : categoryParam as MessageSafetyCategory;
  if (conversationId) {
    const conversation = await findCollegeSafetyConversation(conversationId, collegeId);
    if (!conversation) return Response.json({ error: "Conversation not found." }, { status: 404 });
    return Response.json({ conversation });
  }
  const conversations = await listCollegeSafetyQueue(collegeId, category);
  const rawCounts = await countSafetyMessagesByCategory(collegeId);
  const counts = Object.fromEntries(MESSAGE_SAFETY_CATEGORIES.map((item) => [item, rawCounts[item] ?? 0]));
  return Response.json({ conversations, counts, reportedCount: counts.USER_REPORTED ?? 0 });
});

export const PATCH = auth(async (request) => {
  const session = request.auth;
  if (!await isActiveCollegeAdmin(session, { force: true })) return Response.json({ error: "Forbidden." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Send a valid review action." }, { status: 400 }); }
  if (!body || typeof body !== "object" || !("conversationId" in body) || typeof body.conversationId !== "string" || !("action" in body) || (body.action !== "DISMISS" && body.action !== "SUSPEND")) return Response.json({ error: "Choose dismiss or suspend." }, { status: 400 });
  const conversation = await findSafetyReviewConversation(body.conversationId, session!.user.collegeId!);
  if (!conversation || (conversation.safetyStatus !== "FLAGGED" && conversation.safetyStatus !== "REPORTED" && conversation.openMessageCount === 0)) return Response.json({ error: "Safety report not found." }, { status: 404 });
  if (body.action === "SUSPEND") {
    if (!("memberId" in body) || typeof body.memberId !== "string" || ![conversation.buyerId, conversation.sellerId].includes(body.memberId)) return Response.json({ error: "Choose a participant to suspend." }, { status: 400 });
    const suspended = await moderateConversationSafety(conversation.id, body.memberId, session!.user.collegeId!);
    if (suspended === false) return Response.json({ error: "This member is not active." }, { status: 409 });
    return Response.json({ status: "DISMISSED", suspended: true });
  }
  await moderateConversationSafety(conversation.id, null, session!.user.collegeId!);
  return Response.json({ status: "DISMISSED", suspended: false });
});
