import { auth } from "@/auth";
import { withPerf } from "@/lib/perf";
import { loadListingDetailPage } from "@/lib/listing-detail-loader";
import { findListingForOwner, updateListingDetails, updateListingStatus } from "@/lib/db/queries/listings";
import { requireActiveMember } from "@/lib/member-access";
import { removeListingPhotos, saveListingPhotos } from "@/lib/listing-upload";
import { parseListingFormData, resolveCategory } from "@/lib/listing-form";
import type { ListingStatus } from "@/types/db";

export const GET = withPerf("GET /api/listings/[id]", auth(async (request, context: RouteContext<"/api/listings/[id]">) => {
  const member = await requireActiveMember(request.auth?.user, "Sign in to view this Listing.");
  if (member instanceof Response) return member;

  const { id } = await context.params;
  const data = await loadListingDetailPage(id, member.id, member.collegeId);
  if (!data) return Response.json({ error: "Listing not found." }, { status: 404 });
  return Response.json(data);
}));

export const PATCH = withPerf("PATCH /api/listings/[id]", auth(async (request, context: RouteContext<"/api/listings/[id]">) => {
  const member = await requireActiveMember(request.auth?.user, "Sign in to manage Listings.", { force: true });
  if (member instanceof Response) return member;
  const { id } = await context.params;
  const current = await findListingForOwner(id, member.id, member.collegeId);
  if (!current) return Response.json({ error: "Listing not found." }, { status: 404 });
  let body: unknown;
  try { body = request.headers.get("content-type")?.includes("application/json") ? await request.json() : null; } catch { body = null; }
  if (body && typeof body === "object" && "status" in body) {
    const editableStatuses: string[] = ["AVAILABLE", "RESERVED", "SOLD"];
    const targetStatuses: string[] = [...editableStatuses, "REMOVED"];
    if (typeof body.status !== "string" || !targetStatuses.includes(body.status) || !editableStatuses.includes(current.status)) return Response.json({ error: "This Listing cannot change to that status." }, { status: 400 });
    await updateListingStatus(id, body.status as ListingStatus);
    if (body.status === "REMOVED") await removeListingPhotos(current.photos ?? []);
    return Response.json({ status: body.status });
  }
  if (current.status !== "REJECTED") return Response.json({ error: "Only rejected Listings can be edited and resubmitted." }, { status: 409 });
  const parsedForm = await parseListingFormData(request);
  if (parsedForm instanceof Response) return parsedForm;
  const { form, data } = parsedForm;
  const category = await resolveCategory(member.collegeId, data.categoryId, data.categoryName);
  if (category instanceof Response) return category;
  const photoEntries = form.getAll("photos");
  const uploaded = photoEntries.some((entry) => entry instanceof File && entry.size > 0) ? await saveListingPhotos(photoEntries) : (current.photos ?? []);
  if (uploaded instanceof Response) return uploaded;
  const { title, description, price, condition, meetupSpot } = data;
  try {
    await updateListingDetails({ id, title, description, price, condition, meetupSpot: meetupSpot || null, categoryId: category.id, photos: uploaded });
  } catch (error) {
    if (uploaded !== current.photos) await removeListingPhotos(uploaded);
    throw error;
  }
  if (uploaded !== current.photos) await removeListingPhotos(current.photos ?? []);
  return Response.json({ status: "PENDING" });
}));
