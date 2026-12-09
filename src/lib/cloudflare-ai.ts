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

export async function summarizeConversation(messages: Array<{ sender: string; body: string }>): Promise<string | null> {
  const result = await runModel<{ response?: string }>(CHAT_MODEL, {
    messages: [
      { role: "system", content: "Summarize this marketplace chat for a college safety reviewer in at most 3 short sentences. State what the people said without deciding who is at fault or making claims that are not in the messages. Mention any discussion of meeting arrangements or requests to move contact off the platform. Do not include contact details." },
      { role: "user", content: messages.map((message) => `${message.sender}: ${message.body.replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, "[email]").replace(/(?:\+?\d[\d ().-]{7,}\d)/g, "[phone]").slice(0, 1500)}`).join("\n").slice(0, 9000) },
    ],
    max_tokens: 180,
    temperature: 0.1,
  });
  const text = result?.response?.trim();
  return text && text.length <= 1200 ? text : null;
}

export function detectMessageSafetyConcern(body: string): string | null {
  const text = body.toLowerCase();
  if (/\b(whats?app|instagram|snapchat|telegram|discord|text me|call me|my number|dm me)\b/.test(text) || /(?:\+?\d[\d ().-]{7,}\d)/.test(body) || /[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/.test(body)) return "Possible contact details or off-platform contact";
  if (/\b(threaten|threatening|blackmail|stalk|follow you|come to your room|don't tell anyone|dont tell anyone|send a photo|send pics)\b/.test(text)) return "Possible uncomfortable or unsafe request";
  return null;
}

export async function summarizeConversationById(conversationId: string): Promise<string | null> {
  const { prisma } = await import("@/lib/prisma");
  const messages = await prisma.message.findMany({ where: { conversationId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 30, select: { body: true, sender: { select: { name: true } } } });
  return summarizeConversation(messages.reverse().map(({ body, sender }) => ({ body, sender: sender.name })));
}
