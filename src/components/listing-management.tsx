"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import type { ListingCondition, ListingStatus } from "@/generated/prisma/client";
import { listingConditionLabels, formatListingPrice } from "@/lib/listing-format";

type Category = { id: string; name: string };
type Listing = { id: string; title: string; description: string; price: number; condition: ListingCondition; photos: string[]; meetupSpot: string | null; status: ListingStatus; reviewReason: string | null; category: Category; seller?: { name: string } };

export function PostListingForm() {
  const router = useRouter();
  const [categories, setCategories] = useState<Category[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => { void fetch("/api/my-listings").then((response) => response.json()).then((data) => setCategories(data.categories ?? [])); }, []);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setSaving(true);
    const form = new FormData(event.currentTarget);
    if (form.get("categoryName")) form.delete("categoryId");
    if (!form.get("categoryName")) form.delete("categoryName");
    try {
      const response = await fetch("/api/my-listings", { method: "POST", body: form });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Listing could not be submitted.");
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
  async function load() { const response = await fetch("/api/my-listings"); const data = await response.json(); if (!response.ok) throw new Error(data.error); setListings(data.listings); setCategories(data.categories ?? []); }
  useEffect(() => { void fetch("/api/my-listings").then(async (response) => { const data = await response.json(); if (!response.ok) throw new Error(data.error); setListings(data.listings); setCategories(data.categories ?? []); }).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Listings could not be loaded.")); }, []);
  async function changeStatus(id: string, status: string) { const response = await fetch(`/api/listings/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) }); const data = await response.json(); if (!response.ok) setError(data.error); else await load(); }
  async function resubmit(event: React.FormEvent<HTMLFormElement>, id: string) { event.preventDefault(); setError(""); const form = new FormData(event.currentTarget); if (form.get("categoryName")) form.delete("categoryId"); const response = await fetch(`/api/listings/${id}`, { method: "PATCH", body: form }); const data = await response.json(); if (!response.ok) setError(data.error); else await load(); }
  return <section className="my-listings-panel" aria-label="My Listings">
    {error && <p role="alert" className="listing-form-error">{error}</p>}
    {!listings.length && <p>Your Listings will appear here.</p>}
    {listings.map((listing) => <article className="managed-listing" key={listing.id}>
      <div><p className="section-kicker">{listing.status.replaceAll("_", " ")}</p><h2>{listing.title}</h2><p>{listing.category.name} · {formatListingPrice(listing.price)}</p>{listing.reviewReason && <p><strong>Admin feedback:</strong> {listing.reviewReason}</p>}</div>
      {listing.status === "REJECTED" && <form className="listing-editor listing-resubmit" onSubmit={(event) => void resubmit(event, listing.id)}>
        <label>Title<input name="title" required defaultValue={listing.title} /></label><label>Description<textarea name="description" required defaultValue={listing.description} rows={3} /></label><label>Price (NPR)<input name="price" type="number" min="0" required defaultValue={listing.price} /></label><label>Condition<select name="condition" defaultValue={listing.condition}>{Object.entries(listingConditionLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label>Category<select name="categoryId" defaultValue={listing.category.id}>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label><label>New Category<input name="categoryName" maxLength={60} /></label><label>Replace photos (leave blank to keep current)<input type="file" name="photos" accept="image/jpeg,image/png,image/webp" multiple /></label><button className="button button-small">Edit and resubmit</button>
      </form>}
      {["AVAILABLE", "RESERVED", "SOLD", "REMOVED"].includes(listing.status) && <div className="listing-status-actions"><span>Status: {listing.status}</span>{["AVAILABLE", "RESERVED", "SOLD", "REMOVED"].filter((status) => status !== listing.status).map((status) => <button type="button" className="button button-small button-dark" key={status} onClick={() => void changeStatus(listing.id, status)}>{status === "REMOVED" ? "Remove" : `Mark ${status.toLowerCase()}`}</button>)}</div>}
    </article>)}
  </section>;
}

export function ListingApprovalQueue() {
  const [listings, setListings] = useState<Listing[]>([]);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  async function load() { const response = await fetch("/api/college-admin/listings"); const data = await response.json(); if (!response.ok) throw new Error(data.error); setListings(data.listings); }
  useEffect(() => { void fetch("/api/college-admin/listings").then(async (response) => { const data = await response.json(); if (!response.ok) throw new Error(data.error); setListings(data.listings); }).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Listings could not be loaded.")); }, []);
  async function review(listingId: string, action: "APPROVE" | "REJECT") { const response = await fetch("/api/college-admin/listings", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ listingId, action, reason: reasons[listingId] }) }); const data = await response.json(); if (!response.ok) setError(data.error); else { setError(""); await load(); } }
  return <section className="listing-approval-queue"><h2>Pending Listings</h2>{error && <p role="alert">{error}</p>}{listings.length === 0 && <p>No Listings are waiting for review.</p>}{listings.map((listing) => <article className="managed-listing" key={listing.id}><div><h3>{listing.title}</h3><p>{listing.category.name} · {formatListingPrice(listing.price)} · {listing.condition}</p><p>{listing.description}</p><p>Seller: {listing.seller?.name ?? "Member"}</p>{listing.photos.map((photo) => <Image key={photo} src={photo} alt="Listing photo" width={120} height={100} />)}</div><label>Reason if rejecting<textarea value={reasons[listing.id] ?? ""} onChange={(event) => setReasons({ ...reasons, [listing.id]: event.target.value })} maxLength={500} /></label><div className="listing-status-actions"><button type="button" className="button button-small" onClick={() => void review(listing.id, "APPROVE")}>Approve</button><button type="button" className="button button-small button-dark" onClick={() => void review(listing.id, "REJECT")}>Reject</button></div></article>)}</section>;
}
