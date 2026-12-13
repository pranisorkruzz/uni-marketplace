import { prisma } from "@/lib/prisma";

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const formats = [
  { mime: "image/jpeg", signature: (bytes: Buffer) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff },
  { mime: "image/png", signature: (bytes: Buffer) => bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) },
  { mime: "image/webp", signature: (bytes: Buffer) => bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP" },
];
const imageUrlPattern = /^\/api\/uploads\/([a-z0-9]+)$/;

export async function saveListingPhotos(entries: FormDataEntryValue[]): Promise<string[] | Response> {
  const files = entries.filter((entry): entry is File => entry instanceof File && entry.size > 0);
  if (files.length < 1 || files.length > 5) return Response.json({ error: "Upload between 1 and 5 photos." }, { status: 400 });
  const validated: { bytes: Buffer; mimeType: string }[] = [];
  for (const file of files) {
    if (file.size > MAX_PHOTO_BYTES) return Response.json({ error: "Each photo must be 5 MB or smaller." }, { status: 400 });
    const bytes = Buffer.from(await file.arrayBuffer());
    const format = formats.find((candidate) => candidate.mime === file.type && candidate.signature(bytes));
    if (!format) return Response.json({ error: "Use JPEG, PNG, or WebP photos." }, { status: 400 });
    validated.push({ bytes, mimeType: format.mime });
  }

  const ids: string[] = [];
  try {
    for (const image of validated) {
      const saved = await prisma.uploadedImage.create({ data: { data: Uint8Array.from(image.bytes), mimeType: image.mimeType } });
      ids.push(saved.id);
    }
    return ids.map((id) => `/api/uploads/${id}`);
  } catch (error) {
    if (ids.length) await prisma.uploadedImage.deleteMany({ where: { id: { in: ids } } });
    throw error;
  }
}

export async function removeListingPhotos(urls: string[]): Promise<void> {
  const ids = urls.flatMap((url) => {
    const match = imageUrlPattern.exec(url);
    return match ? [match[1]] : [];
  });
  if (!ids.length) return;
  await prisma.uploadedImage.deleteMany({ where: { id: { in: ids } } });
}
