import { query, withTransaction } from "@/lib/db";
import { newId } from "@/lib/db/id";
import type { ConversationSafetyStatus, ListingStatus, MessageSafetyCategory } from "@/types/db";

export type ConversationMessageRow = {
  id: string;
  body: string;
  senderId: string;
  createdAt: Date;
};

export type MemberConversation = {
  id: string;
  buyerId: string;
  buyer: { id: string; name: string };
  seller: { id: string; name: string };
  listing: { id: string; title: string; status: ListingStatus };
};

export async function findMemberConversation(id: string, memberId: string, collegeId: string) {
  const result = await query<{
    id: string;
    buyerId: string;
    buyerName: string;
    sellerId: string;
    sellerName: string;
    listingId: string;
    listingTitle: string;
    listingStatus: ListingStatus;
    isBlocked: boolean;
  }>(
    `SELECT c."id", c."buyerId", b."name" AS "buyerName", c."sellerId", s."name" AS "sellerName",
            l."id" AS "listingId", l."title" AS "listingTitle", l."status" AS "listingStatus",
            EXISTS (
              SELECT 1 FROM "UserBlock" ub
              WHERE (ub."blockerId" = c."buyerId" AND ub."blockedId" = c."sellerId")
                 OR (ub."blockerId" = c."sellerId" AND ub."blockedId" = c."buyerId")
            ) AS "isBlocked"
     FROM "Conversation" c
     JOIN "Listing" l ON l."id" = c."listingId"
     JOIN "User" b ON b."id" = c."buyerId"
     JOIN "User" s ON s."id" = c."sellerId"
     JOIN "College" bc ON bc."id" = b."collegeId"
     JOIN "College" sc ON sc."id" = s."collegeId"
     WHERE c."id" = $1
       AND (c."buyerId" = $2 OR c."sellerId" = $2)
       AND b."status" = 'ACTIVE' AND b."role" = 'MEMBER' AND b."collegeId" = $3 AND bc."status" = 'ACTIVE'
       AND s."status" = 'ACTIVE' AND s."role" = 'MEMBER' AND s."collegeId" = $3 AND sc."status" = 'ACTIVE'
       AND l."collegeId" = $3 AND l."status" <> 'REMOVED'`,
    [id, memberId, collegeId],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    id: row.id,
    buyerId: row.buyerId,
    buyer: { id: row.buyerId, name: row.buyerName },
    seller: { id: row.sellerId, name: row.sellerName },
    listing: { id: row.listingId, title: row.listingTitle, status: row.listingStatus },
    isBlocked: row.isBlocked,
  } satisfies MemberConversation & { isBlocked: boolean };
}

export async function findMemberConversationWithMessages(
  id: string,
  memberId: string,
  collegeId: string,
  afterId?: string,
) {
  const result = await query<{
    id: string;
    buyerId: string;
    buyerName: string;
    sellerId: string;
    sellerName: string;
    listingId: string;
    listingTitle: string;
    listingStatus: ListingStatus;
    isBlocked: boolean;
    messages: ConversationMessageRow[];
  }>(
    `SELECT c."id", c."buyerId", b."name" AS "buyerName", c."sellerId", s."name" AS "sellerName",
            l."id" AS "listingId", l."title" AS "listingTitle", l."status" AS "listingStatus",
            EXISTS (
              SELECT 1 FROM "UserBlock" ub
              WHERE (ub."blockerId" = c."buyerId" AND ub."blockedId" = c."sellerId")
                 OR (ub."blockerId" = c."sellerId" AND ub."blockedId" = c."buyerId")
            ) AS "isBlocked",
            COALESCE((
              SELECT json_agg(json_build_object(
                'id', m."id", 'body', m."body", 'senderId', m."senderId", 'createdAt', m."createdAt"
              ) ORDER BY m."createdAt" ASC, m."id" ASC)
              FROM "Message" m
              WHERE m."conversationId" = c."id"
                AND ($4::text IS NULL OR EXISTS (
                  SELECT 1 FROM "Message" cur
                  WHERE cur."id" = $4 AND cur."conversationId" = c."id"
                    AND (m."createdAt", m."id") > (cur."createdAt", cur."id")
                ))
            ), '[]'::json) AS "messages"
     FROM "Conversation" c
     JOIN "Listing" l ON l."id" = c."listingId"
     JOIN "User" b ON b."id" = c."buyerId"
     JOIN "User" s ON s."id" = c."sellerId"
     JOIN "College" bc ON bc."id" = b."collegeId"
     JOIN "College" sc ON sc."id" = s."collegeId"
     WHERE c."id" = $1
       AND (c."buyerId" = $2 OR c."sellerId" = $2)
       AND b."status" = 'ACTIVE' AND b."role" = 'MEMBER' AND b."collegeId" = $3 AND bc."status" = 'ACTIVE'
       AND s."status" = 'ACTIVE' AND s."role" = 'MEMBER' AND s."collegeId" = $3 AND sc."status" = 'ACTIVE'
       AND l."collegeId" = $3 AND l."status" <> 'REMOVED'`,
    [id, memberId, collegeId, afterId ?? null],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    conversation: {
      id: row.id,
      buyerId: row.buyerId,
      buyer: { id: row.buyerId, name: row.buyerName },
      seller: { id: row.sellerId, name: row.sellerName },
      listing: { id: row.listingId, title: row.listingTitle, status: row.listingStatus },
      isBlocked: row.isBlocked,
    },
    messages: row.messages,
  };
}

export async function listMemberConversations(memberId: string, collegeId: string) {
  const result = await query<{
    id: string;
    listingId: string;
    listingTitle: string;
    listingPhotos: string[] | null;
    buyerId: string;
    buyerName: string;
    sellerId: string;
    sellerName: string;
    latestBody: string | null;
    latestCreatedAt: Date | null;
  }>(
    `SELECT c."id", l."id" AS "listingId", l."title" AS "listingTitle", l."photos" AS "listingPhotos",
            c."buyerId", b."name" AS "buyerName", c."sellerId", s."name" AS "sellerName",
            m."body" AS "latestBody", m."createdAt" AS "latestCreatedAt"
     FROM "Conversation" c
     JOIN "Listing" l ON l."id" = c."listingId"
     JOIN "User" b ON b."id" = c."buyerId"
     JOIN "User" s ON s."id" = c."sellerId"
     JOIN "College" bc ON bc."id" = b."collegeId"
     JOIN "College" sc ON sc."id" = s."collegeId"
     LEFT JOIN LATERAL (
       SELECT "body", "createdAt" FROM "Message"
       WHERE "conversationId" = c."id"
       ORDER BY "createdAt" DESC, "id" DESC
       LIMIT 1
     ) m ON TRUE
     WHERE (c."buyerId" = $1 OR c."sellerId" = $1)
       AND b."status" = 'ACTIVE' AND b."role" = 'MEMBER' AND b."collegeId" = $2 AND bc."status" = 'ACTIVE'
       AND s."status" = 'ACTIVE' AND s."role" = 'MEMBER' AND s."collegeId" = $2 AND sc."status" = 'ACTIVE'
       AND l."collegeId" = $2 AND l."status" <> 'REMOVED'
     ORDER BY c."updatedAt" DESC`,
    [memberId, collegeId],
  );
  return result.rows.map((row) => ({
    id: row.id,
    listing: { id: row.listingId, title: row.listingTitle, photos: row.listingPhotos ?? [] },
    otherParticipant: row.buyerId === memberId
      ? { id: row.sellerId, name: row.sellerName }
      : { id: row.buyerId, name: row.buyerName },
    latestMessage: row.latestBody !== null && row.latestCreatedAt !== null
      ? { body: row.latestBody, createdAt: row.latestCreatedAt }
      : null,
  }));
}

export async function findConversationParticipants(conversationId: string) {
  const result = await query<{ buyerId: string; sellerId: string }>(
    `SELECT "buyerId", "sellerId" FROM "Conversation" WHERE "id" = $1`,
    [conversationId],
  );
  return result.rows[0] ?? null;
}

export async function isBlockedBetween(firstId: string, secondId: string) {
  const result = await query(
    `SELECT 1 FROM "UserBlock"
     WHERE ("blockerId" = $1 AND "blockedId" = $2) OR ("blockerId" = $2 AND "blockedId" = $1)
     LIMIT 1`,
    [firstId, secondId],
  );
  return result.rowCount === 1;
}

export async function findListingForConversationStart(listingId: string, collegeId: string) {
  const result = await query<{ id: string; sellerId: string }>(
    `SELECT l."id", l."sellerId"
     FROM "Listing" l
     JOIN "User" u ON u."id" = l."sellerId"
     WHERE l."id" = $1 AND l."collegeId" = $2 AND l."status" IN ('AVAILABLE', 'RESERVED')
       AND u."role" = 'MEMBER' AND u."status" = 'ACTIVE' AND u."collegeId" = $2`,
    [listingId, collegeId],
  );
  return result.rows[0] ?? null;
}

export async function findConversationStartForBuyer(listingId: string, collegeId: string, buyerId: string) {
  const result = await query<{ id: string; sellerId: string; isBlocked: boolean }>(
    `SELECT l."id", l."sellerId",
            EXISTS (
              SELECT 1 FROM "UserBlock" ub
              WHERE (ub."blockerId" = $3 AND ub."blockedId" = l."sellerId")
                 OR (ub."blockerId" = l."sellerId" AND ub."blockedId" = $3)
            ) AS "isBlocked"
     FROM "Listing" l
     JOIN "User" u ON u."id" = l."sellerId"
     WHERE l."id" = $1 AND l."collegeId" = $2 AND l."status" IN ('AVAILABLE', 'RESERVED')
       AND u."role" = 'MEMBER' AND u."status" = 'ACTIVE' AND u."collegeId" = $2`,
    [listingId, collegeId, buyerId],
  );
  return result.rows[0] ?? null;
}

export async function createConversationWithMessage(listingId: string, buyerId: string, sellerId: string, body: string) {
  const result = await query<ConversationMessageRow & { conversationId: string }>(
    `WITH conversation AS (
       INSERT INTO "Conversation" ("id", "listingId", "buyerId", "sellerId", "updatedAt")
       VALUES ($1, $2, $3, $4, NOW())
       ON CONFLICT ("listingId", "buyerId") DO UPDATE SET "listingId" = EXCLUDED."listingId"
       RETURNING "id"
     ), inserted AS (
       INSERT INTO "Message" ("id", "conversationId", "senderId", "body")
       SELECT $5, "id", $3, $6 FROM conversation
       RETURNING "id", "conversationId", "senderId", "body", "createdAt"
     ), updated AS (
       UPDATE "Conversation"
       SET "updatedAt" = (SELECT "createdAt" FROM inserted)
       WHERE "id" = (SELECT "id" FROM conversation)
     )
     SELECT "id", "conversationId", "senderId", "body", "createdAt" FROM inserted`,
    [newId(), listingId, buyerId, sellerId, newId(), body],
  );
  const message = result.rows[0];
  return { conversationId: message.conversationId, message };
}

export async function findOrCreateConversation(listingId: string, buyerId: string, sellerId: string) {
  const result = await query<{ id: string }>(
    `INSERT INTO "Conversation" ("id", "listingId", "buyerId", "sellerId", "updatedAt")
     VALUES ($1, $2, $3, $4, NOW())
     ON CONFLICT ("listingId", "buyerId") DO UPDATE SET "listingId" = EXCLUDED."listingId"
     RETURNING "id"`,
    [newId(), listingId, buyerId, sellerId],
  );
  return result.rows[0];
}

export async function createConversationMessage(conversationId: string, senderId: string, body: string) {
  const result = await query<ConversationMessageRow & { conversationId: string }>(
    `WITH inserted AS (
       INSERT INTO "Message" ("id", "conversationId", "senderId", "body")
       VALUES ($1, $2, $3, $4)
       RETURNING "id", "conversationId", "senderId", "body", "createdAt"
     ), updated AS (
       UPDATE "Conversation"
       SET "updatedAt" = (SELECT "createdAt" FROM inserted)
       WHERE "id" = $2
     )
     SELECT "id", "conversationId", "senderId", "body", "createdAt" FROM inserted`,
    [newId(), conversationId, senderId, body],
  );
  return result.rows[0];
}

export async function listConversationMessages(conversationId: string, afterId?: string) {
  const result = await query<ConversationMessageRow>(
    `SELECT m."id", m."body", m."senderId", m."createdAt"
     FROM "Message" m
     WHERE m."conversationId" = $1
       AND ($2::text IS NULL OR EXISTS (
         SELECT 1 FROM "Message" cur
         WHERE cur."id" = $2 AND cur."conversationId" = $1
           AND (m."createdAt", m."id") > (cur."createdAt", cur."id")
       ))
     ORDER BY m."createdAt" ASC, m."id" ASC`,
    [conversationId, afterId ?? null],
  );
  return result.rows;
}

export async function findRecentMessagesForSafety(conversationId: string, excludeMessageId: string) {
  const result = await query<{ body: string; senderName: string }>(
    `SELECT m."body", u."name" AS "senderName"
     FROM "Message" m
     JOIN "User" u ON u."id" = m."senderId"
     WHERE m."conversationId" = $1 AND m."id" <> $2
     ORDER BY m."createdAt" DESC, m."id" DESC
     LIMIT 5`,
    [conversationId, excludeMessageId],
  );
  return result.rows.reverse().map((row) => ({ sender: row.senderName, body: row.body }));
}

export async function flagMessageAndConversation(input: {
  conversationId: string;
  messageId: string;
  senderId: string;
  category: MessageSafetyCategory;
  reason: string;
}) {
  await withTransaction(async (client) => {
    await client.query(
      `UPDATE "Message"
       SET "safetyCategory" = $2::"MessageSafetyCategory", "safetyReason" = $3, "safetyDismissedAt" = NULL
       WHERE "id" = $1`,
      [input.messageId, input.category, input.reason],
    );
    await client.query(
      `UPDATE "Conversation"
       SET "safetyStatus" = 'FLAGGED', "safetyReason" = $2, "safetyUpdatedAt" = NOW(),
           "safetyReporterId" = $3, "updatedAt" = NOW()
       WHERE "id" = $1 AND "safetyStatus" IN ('NONE', 'DISMISSED')`,
      [input.conversationId, input.reason, input.senderId],
    );
  });
}

export async function reportConversation(conversationId: string, reporterId: string, reason: string) {
  const finalReason = reason.slice(0, 300) || "Reported by a participant";
  await withTransaction(async (client) => {
    const latest = await client.query<{ id: string }>(
      `SELECT "id" FROM "Message" WHERE "conversationId" = $1 AND "senderId" <> $2 ORDER BY "createdAt" DESC, "id" DESC LIMIT 1`,
      [conversationId, reporterId],
    );
    if (latest.rows[0]) {
      await client.query(
        `UPDATE "Message"
         SET "safetyCategory" = 'USER_REPORTED', "safetyReason" = $2, "safetyDismissedAt" = NULL
         WHERE "id" = $1 AND ("safetyCategory" IS NULL OR "safetyDismissedAt" IS NOT NULL)`,
        [latest.rows[0].id, finalReason],
      );
    }
    await client.query(
      `UPDATE "Conversation"
       SET "safetyStatus" = 'REPORTED', "safetyReason" = $2, "safetyUpdatedAt" = NOW(),
           "safetyReporterId" = $3, "updatedAt" = NOW()
       WHERE "id" = $1`,
      [conversationId, finalReason, reporterId],
    );
  });
}

export async function saveUserBlock(blockerId: string, blockedId: string) {
  await query(
    `INSERT INTO "UserBlock" ("id", "blockerId", "blockedId")
     VALUES ($1, $2, $3)
     ON CONFLICT ("blockerId", "blockedId") DO NOTHING`,
    [newId(), blockerId, blockedId],
  );
}

type SafetyMessageRow = { id: string; body: string; createdAt: Date; senderId: string; senderName: string; safetyCategory: MessageSafetyCategory | null; safetyReason: string | null; safetyDismissedAt: Date | null };
function mapSafetyMessage(row: SafetyMessageRow) { return { id: row.id, body: row.body, createdAt: row.createdAt, sender: { id: row.senderId, name: row.senderName }, safetyCategory: row.safetyCategory, safetyReason: row.safetyReason, safetyDismissedAt: row.safetyDismissedAt }; }
export async function listSafetyConversationMessages(conversationId: string, category?: MessageSafetyCategory) {
  const result = await query<{
    id: string;
    body: string;
    createdAt: Date;
    senderId: string;
    senderName: string;
    safetyCategory: MessageSafetyCategory | null;
    safetyReason: string | null;
    safetyDismissedAt: Date | null;
  }>(
    `SELECT m."id", m."body", m."createdAt", m."senderId", u."name" AS "senderName",
            m."safetyCategory", m."safetyReason", m."safetyDismissedAt"
     FROM "Message" m
     JOIN "User" u ON u."id" = m."senderId"
     WHERE m."conversationId" = $1
       AND m."safetyCategory" IS NOT NULL
       AND m."safetyDismissedAt" IS NULL
       AND ($2::"MessageSafetyCategory" IS NULL OR m."safetyCategory" = $2::"MessageSafetyCategory")
     ORDER BY m."createdAt" ASC, m."id" ASC`,
    [conversationId, category ?? null],
  );
  return result.rows.map((row) => ({
    id: row.id,
    body: row.body,
    createdAt: row.createdAt,
    sender: { id: row.senderId, name: row.senderName },
    safetyCategory: row.safetyCategory,
    safetyReason: row.safetyReason,
    safetyDismissedAt: row.safetyDismissedAt,
  }));
}

export async function findCollegeSafetyConversation(conversationId: string, collegeId: string) {
  const result = await query<{
    id: string;
    safetyStatus: ConversationSafetyStatus;
    safetyReason: string | null;
    safetyUpdatedAt: Date | null;
    listingTitle: string;
    buyerId: string;
    buyerName: string;
    sellerId: string;
    sellerName: string;
  }>(
    `SELECT c."id", c."safetyStatus", c."safetyReason", c."safetyUpdatedAt",
            l."title" AS "listingTitle", b."id" AS "buyerId", b."name" AS "buyerName",
            s."id" AS "sellerId", s."name" AS "sellerName"
     FROM "Conversation" c
     JOIN "Listing" l ON l."id" = c."listingId"
     JOIN "User" b ON b."id" = c."buyerId"
     JOIN "User" s ON s."id" = c."sellerId"
     WHERE c."id" = $1 AND l."collegeId" = $2 AND b."collegeId" = $2 AND s."collegeId" = $2`,
    [conversationId, collegeId],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    id: row.id,
    safetyStatus: row.safetyStatus,
    safetyReason: row.safetyReason,
    safetyUpdatedAt: row.safetyUpdatedAt,
    listing: { title: row.listingTitle },
    buyer: { id: row.buyerId, name: row.buyerName },
    seller: { id: row.sellerId, name: row.sellerName },
    messages: await listSafetyConversationMessages(conversationId),
  };
}

export async function listCollegeSafetyQueue(collegeId: string, category: MessageSafetyCategory | null) {
  const result = await query<{
    id: string;
    safetyStatus: ConversationSafetyStatus;
    safetyReason: string | null;
    safetyUpdatedAt: Date | null;
    listingTitle: string;
    buyerId: string;
    buyerName: string;
    sellerId: string;
    sellerName: string;
  }>(
    `SELECT c."id", c."safetyStatus", c."safetyReason", c."safetyUpdatedAt",
            l."title" AS "listingTitle", b."id" AS "buyerId", b."name" AS "buyerName",
            s."id" AS "sellerId", s."name" AS "sellerName"
     FROM "Conversation" c
     JOIN "Listing" l ON l."id" = c."listingId"
     JOIN "User" b ON b."id" = c."buyerId"
     JOIN "User" s ON s."id" = c."sellerId"
     WHERE l."collegeId" = $1 AND b."collegeId" = $1 AND s."collegeId" = $1
       AND (
         ($2::"MessageSafetyCategory" = 'USER_REPORTED' AND c."safetyStatus" = 'REPORTED')
         OR EXISTS (
           SELECT 1 FROM "Message" m
           WHERE m."conversationId" = c."id"
             AND m."safetyCategory" IS NOT NULL
             AND m."safetyDismissedAt" IS NULL
             AND ($2::"MessageSafetyCategory" IS NULL OR m."safetyCategory" = $2::"MessageSafetyCategory")
         )
       )
     ORDER BY c."safetyUpdatedAt" DESC`,
    [collegeId, category],
  );
  const conversationIds = result.rows.map((row) => row.id);
  const messageRows = conversationIds.length ? await query<{ id: string; conversationId: string; body: string; createdAt: Date; senderId: string; senderName: string; safetyCategory: MessageSafetyCategory | null; safetyReason: string | null; safetyDismissedAt: Date | null }>(
    `SELECT m."id", m."conversationId", m."body", m."createdAt", m."senderId", u."name" AS "senderName",
            m."safetyCategory", m."safetyReason", m."safetyDismissedAt"
     FROM "Message" m JOIN "User" u ON u."id" = m."senderId"
     WHERE m."conversationId" = ANY($1::text[]) AND m."safetyCategory" IS NOT NULL AND m."safetyDismissedAt" IS NULL
       AND ($2::"MessageSafetyCategory" IS NULL OR m."safetyCategory" = $2::"MessageSafetyCategory")
     ORDER BY m."conversationId", m."createdAt" ASC, m."id" ASC`, [conversationIds, category]) : { rows: [] };
  const messagesByConversation = new Map<string, ReturnType<typeof mapSafetyMessage>[]>();
  for (const row of messageRows.rows) {
    const messages = messagesByConversation.get(row.conversationId) ?? [];
    messages.push(mapSafetyMessage(row));
    messagesByConversation.set(row.conversationId, messages);
  }
  return result.rows.map((row) => ({
    id: row.id, safetyStatus: row.safetyStatus, safetyReason: row.safetyReason, safetyUpdatedAt: row.safetyUpdatedAt,
    listing: { title: row.listingTitle }, buyer: { id: row.buyerId, name: row.buyerName }, seller: { id: row.sellerId, name: row.sellerName },
    messages: messagesByConversation.get(row.id) ?? [],
  }));
}

export async function countSafetyMessagesByCategory(collegeId: string) {
  const result = await query<{ category: MessageSafetyCategory; count: number }>(
    `SELECT m."safetyCategory" AS "category", COUNT(*)::int AS "count"
     FROM "Message" m
     JOIN "Conversation" c ON c."id" = m."conversationId"
     JOIN "Listing" l ON l."id" = c."listingId"
     JOIN "User" b ON b."id" = c."buyerId"
     JOIN "User" s ON s."id" = c."sellerId"
     WHERE m."safetyCategory" IS NOT NULL AND m."safetyDismissedAt" IS NULL
       AND l."collegeId" = $1 AND b."collegeId" = $1 AND s."collegeId" = $1
     GROUP BY m."safetyCategory"`,
    [collegeId],
  );
  return Object.fromEntries(result.rows.map((row) => [row.category, row.count]));
}

export async function findSafetyReviewConversation(conversationId: string, collegeId: string) {
  const result = await query<{
    id: string;
    buyerId: string;
    sellerId: string;
    safetyStatus: ConversationSafetyStatus;
    openMessageCount: number;
  }>(
    `SELECT c."id", c."buyerId", c."sellerId", c."safetyStatus",
            (SELECT COUNT(*)::int FROM "Message" m WHERE m."conversationId" = c."id" AND m."safetyCategory" IS NOT NULL AND m."safetyDismissedAt" IS NULL) AS "openMessageCount"
     FROM "Conversation" c
     JOIN "Listing" l ON l."id" = c."listingId"
     JOIN "User" b ON b."id" = c."buyerId"
     JOIN "User" s ON s."id" = c."sellerId"
     WHERE c."id" = $1 AND l."collegeId" = $2 AND b."collegeId" = $2 AND s."collegeId" = $2`,
    [conversationId, collegeId],
  );
  return result.rows[0] ?? null;
}

export async function moderateConversationSafety(conversationId: string, memberId: string | null, collegeId: string) {
  return withTransaction(async (client) => {
    let suspended = false;
    if (memberId) {
      const result = await client.query(`UPDATE "User" SET "status" = 'SUSPENDED', "statusReason" = 'Suspended after College Admin safety review' WHERE "id" = $1 AND "collegeId" = $2 AND "role" = 'MEMBER' AND "status" = 'ACTIVE'`, [memberId, collegeId]);
      if (!result.rowCount) return false;
      suspended = true;
    }
    await client.query(`UPDATE "Message" SET "safetyDismissedAt" = NOW() WHERE "conversationId" = $1 AND "safetyCategory" IS NOT NULL AND "safetyDismissedAt" IS NULL`, [conversationId]);
    await client.query(`UPDATE "Conversation" SET "safetyStatus" = 'DISMISSED', "safetyUpdatedAt" = NOW(), "updatedAt" = NOW() WHERE "id" = $1`, [conversationId]);
    return suspended;
  });
}
