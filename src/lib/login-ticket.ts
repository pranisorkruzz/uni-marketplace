import { createHmac, timingSafeEqual } from "node:crypto";
import type { UserRole } from "@/types/db";

export type LoginTicketPayload = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  collegeId: string | null;
  exp: number;
};

const TICKET_TTL_MS = 60_000;

function getSecret() {
  return process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET ?? "";
}

function sign(encoded: string, secret: string) {
  return createHmac("sha256", secret).update(encoded).digest("base64url");
}

export function createLoginTicket(user: Omit<LoginTicketPayload, "exp">) {
  const secret = getSecret();
  if (!secret) return null;
  const payload: LoginTicketPayload = { ...user, exp: Date.now() + TICKET_TTL_MS };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${encoded}.${sign(encoded, secret)}`;
}

export function verifyLoginTicket(ticket: string): LoginTicketPayload | null {
  const secret = getSecret();
  if (!secret || !ticket) return null;
  const [encoded, providedSignature] = ticket.split(".");
  if (!encoded || !providedSignature) return null;
  const expectedSignature = sign(encoded, secret);
  const provided = Buffer.from(providedSignature);
  const expected = Buffer.from(expectedSignature);
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as LoginTicketPayload;
    if (!payload.id || !payload.email || payload.exp <= Date.now()) return null;
    if (payload.role !== "PLATFORM_ADMIN" && payload.role !== "COLLEGE_ADMIN" && payload.role !== "MEMBER") return null;
    return payload;
  } catch {
    return null;
  }
}
