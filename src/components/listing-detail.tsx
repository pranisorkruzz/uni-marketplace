"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import { SiteWordmark } from "@/components/site-wordmark";

type Listing = {
  id: string;
  title: string;
  description: string;
  price: number;
  condition: "NEW" | "LIKE_NEW" | "GOOD" | "FAIR";
  photos: string[];
  meetupSpot: string | null;
  category: { id: string; name: string };
  seller: { name: string; departmentBatch: string | null };
};
const conditionLabels: Record<Listing["condition"], string> = { NEW: "New", LIKE_NEW: "Like New", GOOD: "Good", FAIR: "Fair" };

export function ListingDetail({ listingId }: { listingId: string }) {
  const [listing, setListing] = useState<Listing | null>(null);
  const [selectedPhoto, setSelectedPhoto] = useState(0);
  const [error, setError] = useState("");
  const [unauthorized, setUnauthorized] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void fetch(`/api/listings/${encodeURIComponent(listingId)}`, { signal: controller.signal }).then(async (response) => {
      const payload = await response.json();
      if (!response.ok) {
        setUnauthorized(response.status === 401 || response.status === 403);
        throw new Error(payload.error ?? "Listing could not be loaded.");
      }
      setListing(payload.listing);
    }).catch((fetchError: unknown) => {
      if (!controller.signal.aborted) setError(fetchError instanceof Error ? fetchError.message : "Listing could not be loaded.");
    });
    return () => controller.abort();
  }, [listingId]);

  return <main className="browse-page listing-detail-page">
    <header className="browse-header"><SiteWordmark /><nav aria-label="Marketplace navigation"><Link href="/browse">Browse Listings</Link><Link href="/">Home</Link></nav></header>
    <section className="listing-detail-content">
      <Link className="back-to-market" href="/browse">← All Listings</Link>
      {error && <div className="listing-notice" role="alert"><p>{error}</p>{unauthorized && <Link className="button button-small" href="/login">Log in as a Member</Link>}</div>}
      {!listing && !error && <p className="listing-status" role="status">Loading Listing…</p>}
      {listing && <div className="listing-detail-layout">
        <div className="listing-gallery">
          {listing.photos.length > 0 ? <Image className="listing-main-photo" src={listing.photos[selectedPhoto]} alt={`${listing.title}, photo ${selectedPhoto + 1}`} width={1280} height={960} /> : <div className="listing-main-photo listing-photo-placeholder">Campus Marketplace</div>}
          {listing.photos.length > 1 && <div className="listing-thumbnails" aria-label="Listing photos">{listing.photos.map((photo, index) => <button type="button" aria-label={`Show photo ${index + 1}`} aria-pressed={selectedPhoto === index} key={`${photo}-${index}`} onClick={() => setSelectedPhoto(index)}><Image src={photo} alt="" width={200} height={200} /></button>)}</div>}
        </div>
        <article className="listing-detail-copy">
          <p className="section-kicker">{listing.category.name} <span aria-hidden="true">·</span> {conditionLabels[listing.condition]}</p>
          <h1>{listing.title}</h1>
          <p className="listing-detail-price">NPR {listing.price.toLocaleString("en-NP")}</p>
          <div className="listing-description"><h2>About this Listing</h2><p>{listing.description}</p></div>
          {listing.meetupSpot && <div className="listing-meetup"><span>Suggested campus meetup</span><strong>{listing.meetupSpot}</strong></div>}
          <div className="listing-seller"><span>Listed by</span><strong>{listing.seller.name}</strong>{listing.seller.departmentBatch && <p>{listing.seller.departmentBatch}</p>}</div>
        </article>
      </div>}
    </section>
  </main>;
}
