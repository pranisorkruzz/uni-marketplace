import { hash } from "bcryptjs";
import { z } from "zod";
import { createCollegeAndInitialAdmin } from "@/lib/db/queries/colleges";
import { uniqueViolationConstraint } from "@/lib/db/errors";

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
  const constraint = uniqueViolationConstraint(error);
  if (constraint === "College_slug_key") return "slug";
  if (constraint === "User_email_key") return "adminEmail";
  const details = typeof error === "object" && error !== null && "detail" in error ? String(error.detail) : "";
  if (details.toLowerCase().includes("slug")) return "slug";
  if (details.toLowerCase().includes("email")) return "adminEmail";
  return undefined;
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
    const college = await createCollegeAndInitialAdmin({
      collegeName,
      slug,
      city,
      adminName,
      adminEmail,
      passwordHash,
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
