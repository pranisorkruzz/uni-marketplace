import { afterEach, describe, expect, it, vi } from "vitest";
import { createListingEmbedding, detectMessageSafetyConcern } from "@/lib/cloudflare-ai";

describe("Cloudflare AI helpers", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("uses the configured BGE model and validates the 1024 value response", async () => {
    vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "account-test");
    vi.stubEnv("CLOUDFLARE_API_TOKEN", "token-test");
    let requestUrl = "";
    const fetchMock = vi.fn((...args: Parameters<typeof fetch>) => { requestUrl = String(args[0]); return Promise.resolve(Response.json({ success: true, result: { data: [Array(1024).fill(0.25)] } })); });
    vi.stubGlobal("fetch", fetchMock);
    const vector = await createListingEmbedding("textbook for university courses");
    expect(vector).toHaveLength(1024);
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(requestUrl).toContain("@cf/baai/bge-large-en-v1.5");
  });

  it("flags sharing contact details for a human review without blocking the message", () => {
    expect(detectMessageSafetyConcern("Message me on WhatsApp 9812345678")).toMatchObject({ category: "OFF_PLATFORM_CONTACT", reason: expect.stringMatching(/contact/i) });
    expect(detectMessageSafetyConcern("Can we meet at the library entrance at noon?")).toBeNull();
  });
});
