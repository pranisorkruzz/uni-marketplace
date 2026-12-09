import { MessageSafetyCategory } from "@/generated/prisma/client";

const EMBEDDING_MODEL = "@cf/baai/bge-large-en-v1.5";
const CHAT_MODEL = "@cf/meta/llama-3.1-8b-instruct-fast";
const MAX_EMBEDDING_CHARS = 1800;

type CloudflareResponse<T> = { success?: boolean; result?: T; errors?: Array<{ message?: string }> };

async function runModel<T>(model: string, input: unknown): Promise<T | null> {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim();
  if (!accountId || !apiToken) return null;
  try {
    const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${model}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiToken}`, "Content-Type": "application/json" },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) return null;
    const payload = await response.json() as CloudflareResponse<T>;
    return payload.success && payload.result ? payload.result : null;
  } catch {
    return null;
  }
}

export async function createListingEmbedding(text: string): Promise<number[] | null> {
  const result = await runModel<{ data?: number[][] }>(EMBEDDING_MODEL, { text: [text.slice(0, MAX_EMBEDDING_CHARS)] });
  const vector = result?.data?.[0];
  return vector?.length === 1024 && vector.every(Number.isFinite) ? vector : null;
}

export async function enhanceListingDescription(title: string, category: string, description: string): Promise<string | null> {
  const result = await runModel<{ response?: string }>(CHAT_MODEL, {
    messages: [
      { role: "system", content: "Rewrite a student's marketplace listing description to be clear, helpful, and honest. Keep every factual claim grounded in the supplied text. Do not invent condition, specifications, included items, reasons for selling, or promises. Do not add personal contact details. Return only the improved description, in the same language as the draft. Keep it under 120 words." },
      { role: "user", content: `Title: ${title.slice(0, 120)}\nCategory: ${category.slice(0, 60)}\nDraft: ${description.slice(0, 1500)}` },
    ],
    max_tokens: 220,
    temperature: 0.25,
  });
  const text = result?.response?.trim();
  return text && text.length <= 5000 ? text : null;
}

export type MessageSafetyClassification = { category: MessageSafetyCategory; reason: string };
type AIMessageSafetyClassification = MessageSafetyClassification | { category: "NONE"; reason: "" };

export function detectMessageSafetyConcern(body: string): MessageSafetyClassification | null {
  const text = body.toLowerCase();
  if (/\b(whats?app|instagram|snapchat|telegram|discord|text me|call me|my number|dm me)\b/.test(text) || /(?:\+?\d[\d ().-]{7,}\d)/.test(body) || /[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/.test(body)) return { category: MessageSafetyCategory.OFF_PLATFORM_CONTACT, reason: "Possible contact details or off-platform contact" };
  if (/\b(meet|meeting|meetup|come|go)\b.{0,60}\b(outside|off campus|off-campus|outside college|bus station|hotel|room|house|home|park)\b|\b(outside|off campus|off-campus|bus station|hotel|room|house|home|park)\b.{0,60}\b(meet|meeting|meetup)\b/.test(text)) return { category: MessageSafetyCategory.OFF_CAMPUS_MEETUP, reason: "Possible request to meet away from campus" };
  if (/\b(threaten|threatening|blackmail|stalk|follow you|come to your room|don't tell anyone|dont tell anyone|send a photo|send pics|pay first|advance payment|payment link|wire money|gift card)\b/.test(text)) return { category: MessageSafetyCategory.SCAM_UNSAFE_REQUEST, reason: "Possible unsafe request or suspicious payment" };
  if (/\b(idiot|stupid|shut up|loser|hate you|kill you|hurt you|damn|fuck|bitch|bastard)\b/.test(text)) return { category: MessageSafetyCategory.ABUSIVE_LANGUAGE, reason: "Possible abusive or threatening language" };
  return null;
}

export async function classifyMessageSafety(body: string, context: Array<{ sender: string; body: string }>): Promise<AIMessageSafetyClassification | null> {
  const result = await runModel<{ response?: unknown }>(CHAT_MODEL, {
    messages: [
      { role: "system", content: 'Review a student marketplace chat for safety. Use context only to understand the newest message; classify only that newest message. Categories: OFF_PLATFORM_CONTACT (sharing/requesting personal contact or moving chats to apps), ABUSIVE_LANGUAGE (direct insults, harassment, slurs or threats), OFF_CAMPUS_MEETUP (arranging a meetup away from campus or in an isolated place), SCAM_UNSAFE_REQUEST (suspicious payment or inappropriate/unsafe requests). Be conservative: ordinary discussion, quoted text, negation, and harmless context are not violations. Return JSON only: {"category":"...","reason":"brief, neutral reason"} or {"category":"NONE","reason":""}.' },
      { role: "user", content: `Recent context (oldest first):\n${context.map((item) => `${item.sender}: ${item.body.slice(0, 500)}`).join("\n")}\n\nNEWEST MESSAGE TO CLASSIFY (only this message):\n${body.slice(0, 2000)}` },
    ],
    max_tokens: 100,
    temperature: 0,
  });
  const raw = result?.response;
  let parsed: { category?: unknown; reason?: unknown } | null = null;
  if (raw && typeof raw === "object") {
    parsed = raw as { category?: unknown; reason?: unknown };
  } else if (typeof raw === "string") {
    const match = raw.match(/\{[\s\S]*\}/)?.[0];
    if (!match) return null;
    try { parsed = JSON.parse(match) as { category?: unknown; reason?: unknown }; } catch { return null; }
  }
  if (!parsed) return null;
  const categories: string[] = Object.values(MessageSafetyCategory).filter((category) => category !== MessageSafetyCategory.USER_REPORTED);
  if (parsed.category === "NONE") return { category: "NONE", reason: "" };
  if (typeof parsed.category !== "string" || !categories.includes(parsed.category) || typeof parsed.reason !== "string") return null;
  return { category: parsed.category as MessageSafetyCategory, reason: parsed.reason.slice(0, 300) };
}
