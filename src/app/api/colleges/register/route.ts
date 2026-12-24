import { hash } from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

const registrationSchema = z.object({
  collegeName: z.string().trim().min(2, "Enter the College name.").max(120),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, "Use at least 3 characters for the URL.")
    .max(48, "Keep the URL under 48 characters.")
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Use lowercase letters, numbers, and single hyphens only.",
    ),
  city: z.string().trim().min(2, "Enter the city.").max(100),
  adminName: z
    .string()
    .trim()
    .min(2, "Enter the College Admin's name.")
    .max(100),
  adminEmail: z
    .string()
    .trim()
    .toLowerCase()
    .email("Enter a valid email address.")
    .max(254),
  password: z
    .string()
    .min(10, "Use at least 10 characters.")
    .max(128, "Use 128 characters or fewer."),
});

function uniqueConflictField(
  error: unknown,
): "slug" | "adminEmail" | undefined {
  if (
    typeof error !== "object" ||
    error === null ||
    !("code" in error) ||
    error.code !== "P2002"
  )
    return;

  const target =
    "meta" in error &&
    typeof error.meta === "object" &&
    error.meta !== null &&
    "target" in error.meta
      ? error.meta.target
      : undefined;
  const details = "message" in error ? String(error.message) : "";
  const fields = Array.isArray(target)
    ? target.map(String)
    : [String(target ?? ""), details];

  if (fields.some((field) => field.toLowerCase().includes("slug")))
    return "slug";
  if (fields.some((field) => field.toLowerCase().includes("email")))
    return "adminEmail";
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "Send the registration details as JSON." },
      { status: 400 },
    );
  }

  const parsed = registrationSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      {
        error: "Check the highlighted fields and try again.",
        fields: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const { collegeName, slug, city, adminName, adminEmail, password } =
    parsed.data;
  const passwordHash = await hash(password, 10);

  try {
    const college = await prisma.college.create({
      data: {
        name: collegeName,
        slug,
        city,
        status: "PENDING",
        admins: {
          create: {
            name: adminName,
            email: adminEmail,
            passwordHash,
            role: "COLLEGE_ADMIN",
            status: "PENDING",
          },
        },
      },
      select: { name: true, slug: true, status: true },
    });

    return Response.json({ college, status: college.status }, { status: 201 });
  } catch (error) {
    const field = uniqueConflictField(error);
    if (field) {
      const message =
        field === "slug"
          ? "That College URL is already taken. Choose another one."
          : "An account with this email already exists.";
      return Response.json({ error: message, field }, { status: 409 });
    }

    console.error("College registration failed", error);
    return Response.json(
      { error: "We couldn't save your request. Please try again." },
      { status: 500 },
    );
  }
}
