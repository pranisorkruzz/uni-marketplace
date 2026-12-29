import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ insert: vi.fn(), remove: vi.fn() }));
vi.mock("@/lib/db/queries/uploads", () => ({ insertUploadedImage: mocks.insert, deleteUploadedImages: mocks.remove }));

import { saveListingPhotos } from "./listing-upload";

const file = (data: number[], type: string, name = "photo") => new File([Buffer.from(data)], name, { type });

describe("saveListingPhotos", () => {
  it.each([
    ["JPEG", [0xff, 0xd8, 0xff, 0x00], "image/jpeg"],
    ["PNG", [137, 80, 78, 71, 13, 10, 26, 10], "image/png"],
    ["WebP", [82, 73, 70, 70, 0, 0, 0, 0, 87, 69, 66, 80], "image/webp"],
  ])("accepts valid %s magic bytes", async (_label, bytes, mime) => {
    mocks.insert.mockResolvedValueOnce("imageid");
    const result = await saveListingPhotos([file(bytes, mime)]);
    expect(result).toEqual(["/api/uploads/imageid"]);
  });
  it("rejects spoofed MIME types and SVG", async () => {
    expect((await saveListingPhotos([file([0, 1, 2], "image/jpeg")]) as Response).status).toBe(400);
    expect((await saveListingPhotos([file([60, 115, 118, 103], "image/svg+xml")]) as Response).status).toBe(400);
  });
  it("enforces per-file and total request limits", async () => {
    const tooLarge = file([0xff, 0xd8, 0xff], "image/jpeg");
    Object.defineProperty(tooLarge, "size", { value: 4 * 1024 * 1024 + 1 });
    expect(await (await saveListingPhotos([tooLarge]) as Response).json()).toMatchObject({ error: "Each photo must be 4 MB or smaller." });
    const files = [1, 2].map(() => { const entry = file([0xff, 0xd8, 0xff], "image/jpeg"); Object.defineProperty(entry, "size", { value: 2.3 * 1024 * 1024 }); return entry; });
    expect(await (await saveListingPhotos(files) as Response).json()).toMatchObject({ error: "Photos must total 4.5 MB or less per upload." });
  });
});
