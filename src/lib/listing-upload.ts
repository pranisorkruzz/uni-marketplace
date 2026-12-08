import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const formats = [
  { mime: "image/jpeg", extension: "jpg", signature: (bytes: Buffer) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff },
  { mime: "image/png", extension: "png", signature: (bytes: Buffer) => bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) },
  { mime: "image/webp", extension: "webp", signature: (bytes: Buffer) => bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP" },
];

export async function saveListingPhotos(entries: FormDataEntryValue[]): Promise<string[] | Response> {
  const files = entries.filter((entry): entry is File => entry instanceof File && entry.size > 0);
  if (files.length < 1 || files.length > 5) return Response.json({ error: "Upload between 1 and 5 photos." }, { status: 400 });
  const validated: { bytes: Buffer; extension: string }[] = [];
  for (const file of files) {
    if (file.size > MAX_PHOTO_BYTES) return Response.json({ error: "Each photo must be 5 MB or smaller." }, { status: 400 });
    const bytes = Buffer.from(await file.arrayBuffer());
    const format = formats.find((candidate) => candidate.mime === file.type && candidate.signature(bytes));
    if (!format) return Response.json({ error: "Use JPEG, PNG, or WebP photos." }, { status: 400 });
    validated.push({ bytes, extension: format.extension });
  }
  const directory = path.join(process.cwd(), "public", "uploads", "listings");
  await mkdir(directory, { recursive: true });
  const urls: string[] = [];
  const filePaths: string[] = [];
  try {
    for (const { bytes, extension } of validated) {
      const filename = `${randomUUID()}.${extension}`;
      const filePath = path.join(directory, filename);
      await writeFile(filePath, bytes, { flag: "wx" });
      filePaths.push(filePath);
      urls.push(`/uploads/listings/${filename}`);
    }
  } catch (error) {
    await Promise.all(filePaths.map((filePath) => unlink(filePath).catch(() => undefined)));
    throw error;
  }
  return urls;
}

export async function removeListingPhotos(urls: string[]): Promise<void> {
  const directory = path.join(process.cwd(), "public", "uploads", "listings");
  const results = await Promise.allSettled(urls.map(async (url) => {
    const match = /^\/uploads\/listings\/([\w-]+\.(?:jpg|png|webp))$/.exec(url);
    if (!match) return;
    await unlink(path.join(directory, match[1])).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error;
    });
  }));
  for (const result of results) {
    if (result.status === "rejected") console.error("Could not remove an unused Listing photo.", result.reason);
  }
}
