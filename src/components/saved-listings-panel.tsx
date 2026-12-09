"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { ListingCondition, ListingStatus } from "@/generated/prisma/client";
import { formatListingPrice, listingConditionLabels } from "@/lib/listing-format";
import { readJson } from "@/lib/read-json";
import { SaveListingButton } from "@/components/save-listing-button";

type SavedListing = {
  id: string;
  title: string;
  price: number;
  condition: ListingCondition;
  status: ListingStatus;
  photos: string[];
  category: { id: string; name: string };
  member: { name: string };
  savedAt: string;
};

export function SavedListingsPanel() {
  const [listings, setListings] = useState<SavedListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/saved-listings", { signal: controller.signal }).then(async (response) => {
      const payload = await readJson<{ error?: string; savedListings?: SavedListing[] }>(response);
      if (!response.ok) throw new Error(payload?.error ?? "Saved Listings could not be loaded.");
      setListings(payload?.savedListings ?? []);
    }).catch((reason: unknown) => {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Saved Listings could not be loaded.");
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);

  return <>
    {loading && <p className="listing-status" role="status">Loading Saved Listings…</p>}
    {error && <p className="listing-form-error" role="alert">{error}</p>}
    {!loading && !error && listings.length === 0 && <div className="saved-listings-empty"><p>You haven’t saved any Listings yet.</p><Link className="button button-small" href="/browse">Browse Listings</Link></div>}
    {!loading && !error && listings.length > 0 && <div className="saved-listings-grid">{listings.map((listing) => <article className="saved-listing-card" key={listing.id}>
      <Link className="saved-listing-link" href={`/listings/${encodeURIComponent(listing.id)}`}>
        {listing.photos[0] ? <Image src={listing.photos[0]} alt={listing.title} width={960} height={720} /> : <div className="saved-listing-placeholder" aria-hidden="true">Handover</div>}
        <div className="saved-listing-copy"><span className="listing-category-label">{listing.category.name}</span><h2>{listing.title}</h2><p>{listingConditionLabels[listing.condition]} · {listing.member.name}</p><strong>{formatListingPrice(listing.price)}</strong></div>
      </Link>
      <div className="saved-listing-actions"><span className={`saved-status saved-status--${listing.status.toLowerCase()}`}>{listing.status === "AVAILABLE" ? "Available" : listing.status === "RESERVED" ? "Reserved" : listing.status === "SOLD" ? "Sold" : listing.status === "REMOVED" ? "Removed" : listing.status[0] + listing.status.slice(1).toLowerCase()}</span><SaveListingButton listingId={listing.id} initialSaved /></div>
    </article>)}</div>}
  </>;
}
