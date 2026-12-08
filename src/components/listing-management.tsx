"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import type { ListingCondition, ListingStatus } from "@/generated/prisma/client";
import { listingConditionLabels, formatListingPrice } from "@/lib/listing-format";

type Category = { id: string; name: string };
type Listing = { id: string; title: string; description: string; price: number; condition: ListingCondition; photos: string[]; meetupSpot: string | null; status: ListingStatus; reviewReason: string | null; category: Category; member?: { name: string } };

async function readJson<T>(response: Response, fallbackError: string): Promise<T> {
  const text = await response.text();
  let data: (T & { error?: string }) | null = null;
  if (text) {
    try {
      data = JSON.parse(text) as T & { error?: string };
    } catch {
      throw new Error(fallbackError);
    }
  }
  if (!response.ok) throw new Error(data?.error ?? fallbackError);
  if (!data) throw new Error(fallbackError);
  return data;
}

export function PostListingForm() {
  const router = useRouter();
  const [categories, setCategories] = useState<Category[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    void fetch("/api/my-listings")
      .then((response) => readJson<{ categories?: Category[] }>(response, "Categories could not be loaded."))
      .then((data) => setCategories(data.categories ?? []))
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Categories could not be loaded."));
  }, []);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setSaving(true);
    const form = new FormData(event.currentTarget);
    if (form.get("categoryName")) form.delete("categoryId");
    if (!form.get("categoryName")) form.delete("categoryName");
    try {
      const response = await fetch("/api/my-listings", { method: "POST", body: form });
      await readJson(response, "Listing could not be submitted.");
      router.push("/my-listings?submitted=1");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Listing could not be submitted."); }
    finally { setSaving(false); }
  }
  return <form className="listing-editor" onSubmit={submit}>
    <label>Title<input name="title" required minLength={3} maxLength={120} /></label>
    <label>Description<textarea name="description" required minLength={10} maxLength={5000} rows={5} /></label>
    <label>Price (NPR)<input name="price" type="number" min="0" max="100000000" required /></label>
    <label>Condition<select name="condition" required>{Object.entries(listingConditionLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
    <label>Existing Category<select name="categoryId" defaultValue=""><option value="">Choose one or enter a new Category</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
    <label>New College Category<input name="categoryName" maxLength={60} placeholder="Optional if you chose an existing Category" /></label>
    <label>Meetup spot<input name="meetupSpot" maxLength={200} placeholder="Optional" /></label>
    <label>Photos <span>(1–5, JPEG/PNG/WebP, up to 5 MB each)</span><input name="photos" type="file" accept="image/jpeg,image/png,image/webp" multiple required /></label>
    {error && <p role="alert" className="listing-form-error">{error}</p>}
    <button className="button" disabled={saving}>{saving ? "Submitting…" : "Submit for approval"}</button>
  </form>;
}

export function MyListingsPanel() {
  const [listings, setListings] = useState<Listing[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [error, setError] = useState("");
  async function load() { const data = await readJson<{ listings: Listing[]; categories?: Category[] }>(await fetch("/api/my-listings"), "Listings could not be loaded."); setListings(data.listings); setCategories(data.categories ?? []); }
  useEffect(() => {
    void fetch("/api/my-listings")
      .then((response) => readJson<{ listings: Listing[]; categories?: Category[] }>(response, "Listings could not be loaded."))
      .then((data) => { setListings(data.listings); setCategories(data.categories ?? []); })
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Listings could not be loaded."));
  }, []);
  async function changeStatus(id: string, status: string) { try { await readJson(await fetch(`/api/listings/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) }), "Listing status could not be updated."); await load(); } catch (reason) { setError(reason instanceof Error ? reason.message : "Listing status could not be updated."); } }
  async function resubmit(event: React.FormEvent<HTMLFormElement>, id: string) { event.preventDefault(); setError(""); const form = new FormData(event.currentTarget); if (form.get("categoryName")) form.delete("categoryId"); try { await readJson(await fetch(`/api/listings/${id}`, { method: "PATCH", body: form }), "Listing could not be resubmitted."); await load(); } catch (reason) { setError(reason instanceof Error ? reason.message : "Listing could not be resubmitted."); } }
  return <section className="my-listings-panel" aria-label="My Listings">
    {error && <p role="alert" className="listing-form-error">{error}</p>}
    {!listings.length && <p>Your Listings will appear here.</p>}
    {listings.map((listing) => <article className="managed-listing" key={listing.id}>
      <div><p className="section-kicker">{listing.status.replaceAll("_", " ")}</p><h2>{listing.title}</h2><p>{listing.category.name} · {formatListingPrice(listing.price)}</p>{listing.reviewReason && <p><strong>Admin feedback:</strong> {listing.reviewReason}</p>}</div>
      {listing.status === "REJECTED" && <form className="listing-editor listing-resubmit" onSubmit={(event) => void resubmit(event, listing.id)}>
        <label>Title<input name="title" required defaultValue={listing.title} /></label><label>Description<textarea name="description" required defaultValue={listing.description} rows={3} /></label><label>Price (NPR)<input name="price" type="number" min="0" required defaultValue={listing.price} /></label><label>Condition<select name="condition" defaultValue={listing.condition}>{Object.entries(listingConditionLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label>Category<select name="categoryId" defaultValue={listing.category.id}>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label><label>New Category<input name="categoryName" maxLength={60} /></label><label>Meetup spot<input name="meetupSpot" maxLength={200} defaultValue={listing.meetupSpot ?? ""} placeholder="Optional" /></label><label>Replace photos (leave blank to keep current)<input type="file" name="photos" accept="image/jpeg,image/png,image/webp" multiple /></label><button className="button button-small">Edit and resubmit</button>
      </form>}
      {["AVAILABLE", "RESERVED", "SOLD", "REMOVED"].includes(listing.status) && <div className="listing-status-actions"><span>Status: {listing.status}</span>{listing.status !== "REMOVED" && ["AVAILABLE", "RESERVED", "SOLD", "REMOVED"].filter((status) => status !== listing.status).map((status) => <button type="button" className="button button-small button-dark" key={status} onClick={() => void changeStatus(listing.id, status)}>{status === "REMOVED" ? "Remove" : `Mark ${status.toLowerCase()}`}</button>)}</div>}
    </article>)}
  </section>;
}

export function ListingApprovalQueue() {
  const [listings, setListings] = useState<Listing[]>([]);
  const [activeListings, setActiveListings] = useState<Listing[]>([]);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  async function load() {
    const data = await readJson<{ listings: Listing[]; activeListings?: Listing[] }>(await fetch("/api/college-admin/listings"), "Listings could not be loaded.");
    setListings(data.listings);
    setActiveListings(data.activeListings ?? []);
  }
  useEffect(() => {
    void fetch("/api/college-admin/listings")
      .then((response) => readJson<{ listings: Listing[]; activeListings?: Listing[] }>(response, "Listings could not be loaded."))
      .then((data) => { setListings(data.listings); setActiveListings(data.activeListings ?? []); })
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Listings could not be loaded."));
  }, []);
  async function review(listingId: string, action: "APPROVE" | "REJECT") { try { await readJson(await fetch("/api/college-admin/listings", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ listingId, action, reason: reasons[listingId] }) }), "Listing review could not be saved."); setError(""); await load(); } catch (reason) { setError(reason instanceof Error ? reason.message : "Listing review could not be saved."); } }
  async function remove(listingId: string) {
    const reason = window.prompt("Removal reason (optional):", "");
    if (reason === null) return;
    try { await readJson(await fetch("/api/college-admin/listings", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ listingId, action: "REMOVE", reason }) }), "Listing could not be removed."); setError(""); await load(); } catch (reason) { setError(reason instanceof Error ? reason.message : "Listing could not be removed."); }
  }
  return <section className="listing-approval-queue">
    <h2>Pending Listings</h2>
    {error && <p role="alert">{error}</p>}
    {listings.length === 0 && <p>No Listings are waiting for review.</p>}
    {listings.map((listing) => <article className="managed-listing" key={listing.id}><div><h3>{listing.title}</h3><p>{listing.category.name} · {formatListingPrice(listing.price)} · {listing.condition}</p><p>{listing.description}</p><p>Member: {listing.member?.name ?? "Member"}</p>{listing.photos.map((photo) => <Image key={photo} src={photo} alt="Listing photo" width={120} height={100} />)}</div><label>Rejection reason<textarea value={reasons[listing.id] ?? ""} onChange={(event) => setReasons({ ...reasons, [listing.id]: event.target.value })} maxLength={500} /></label><div className="listing-status-actions"><button type="button" className="button button-small" onClick={() => void review(listing.id, "APPROVE")}>Approve</button><button type="button" className="button button-small button-dark" onClick={() => void review(listing.id, "REJECT")}>Reject</button></div></article>)}
    <h2 className="listing-queue-subheading">Active Listings</h2>
    {activeListings.length === 0 && <p>No active Listings to moderate.</p>}
    {activeListings.map((listing) => <article className="managed-listing" key={listing.id}><div><p className="section-kicker">{listing.status}</p><h3>{listing.title}</h3><p>{listing.category.name} · {formatListingPrice(listing.price)} · {listing.condition}</p><p>Member: {listing.member?.name ?? "Member"}</p></div><div className="listing-status-actions"><span /> <button type="button" className="button button-small button-dark" onClick={() => void remove(listing.id)}>Remove Listing</button></div></article>)}
  </section>;
}
