import { query } from "@/lib/db";
import { newId } from "@/lib/db/id";

export async function insertUploadedImage(data: Buffer, mimeType: string) {
  const result = await query<{ id: string }>(
    `INSERT INTO "UploadedImage" ("id", "data", "mimeType") VALUES ($1, $2, $3) RETURNING "id"`,
    [newId(), data, mimeType],
  );
  return result.rows[0].id;
}

export async function deleteUploadedImages(ids: string[]) {
  if (!ids.length) return;
  await query(`DELETE FROM "UploadedImage" WHERE "id" = ANY($1::text[])`, [ids]);
}

export async function getUploadedImage(id: string) {
  const result = await query<{ data: Buffer; mimeType: string }>(
    `SELECT "data", "mimeType" FROM "UploadedImage" WHERE "id" = $1`,
    [id],
  );
  return result.rows[0] ?? null;
}
