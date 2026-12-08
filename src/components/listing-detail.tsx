"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { SiteWordmark } from "@/components/site-wordmark";
import type { ListingCondition } from "@/generated/prisma/client";
import { formatListingPrice, listingConditionLabels } from "@/lib/listing-format";
import { ListingNotice } from "@/components/listing-notice";

type Listing = {
  id: string;
  title: string;
  description: string;
  price: number;
  condition: ListingCondition;
  photos: string[];
  meetupSpot: string | null;
  category: { id: string; name: string };
  member: { id: string; name: string; departmentBatch: string | null };
  currentMemberId: string;
};
export function ListingDetail({ listingId }: { listingId: string }) {
  const router = useRouter();
  const [listing, setListing] = useState<Listing | null>(null);
  const [selectedPhoto, setSelectedPhoto] = useState(0);
  const [error, setError] = useState("");
  const [unauthorized, setUnauthorized] = useState(false);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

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

  async function contactSeller(text: string) {
    if (!listing || sending) return;
    setSending(true);
    setError("");
    try {
      const response = await fetch("/api/conversations", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ listingId: listing.id, message: text }) });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Message could not be sent.");
      router.push(`/messages/${encodeURIComponent(payload.conversation.id)}`);
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : "Message could not be sent.");
    } finally {
      setSending(false);
    }
  }

  return <main className="browse-page listing-detail-page">
    <header className="browse-header"><SiteWordmark /><nav aria-label="Marketplace navigation"><Link href="/browse">Browse Listings</Link><Link href="/messages">Inbox</Link><Link href="/">Home</Link></nav></header>
    <section className="listing-detail-content">
      <Link className="back-to-market" href="/browse">← All Listings</Link>
      {error && <ListingNotice message={error} unauthorized={unauthorized} />}
      {!listing && !error && <p className="listing-status" role="status">Loading Listing…</p>}
      {listing && <div className="listing-detail-layout">
        <div className="listing-gallery">
          {listing.photos.length > 0 ? <Image className="listing-main-photo" src={listing.photos[selectedPhoto]} alt={`${listing.title}, photo ${selectedPhoto + 1}`} width={1280} height={960} /> : <div className="listing-main-photo listing-photo-placeholder">Campus Marketplace</div>}
          {listing.photos.length > 1 && <div className="listing-thumbnails" aria-label="Listing photos">{listing.photos.map((photo, index) => <button type="button" aria-label={`Show photo ${index + 1}`} aria-pressed={selectedPhoto === index} key={`${photo}-${index}`} onClick={() => setSelectedPhoto(index)}><Image src={photo} alt="" width={200} height={200} /></button>)}</div>}
        </div>
        <article className="listing-detail-copy">
          <p className="section-kicker">{listing.category.name} <span aria-hidden="true">·</span> {listingConditionLabels[listing.condition]}</p>
          <h1>{listing.title}</h1>
          <p className="listing-detail-price">{formatListingPrice(listing.price)}</p>
          <div className="listing-description"><h2>About this Listing</h2><p>{listing.description}</p></div>
          {listing.meetupSpot && <div className="listing-meetup"><span>Suggested meetup spot</span><strong>{listing.meetupSpot}</strong></div>}
          <div className="listing-seller"><span>Listed by</span><strong>{listing.member.name}</strong>{listing.member.departmentBatch && <p>{listing.member.departmentBatch}</p>}</div>
          {listing.currentMemberId !== listing.member.id && <section className="listing-contact" aria-label="Contact seller">
            <h2>Message the seller</h2>
            <div className="quick-replies">
              {["Is this still available?", "Can we meet on campus?"].map((starter) => <button type="button" key={starter} disabled={sending} onClick={() => void contactSeller(starter)}>{starter}</button>)}
            </div>
            <form onSubmit={(event) => { event.preventDefault(); const text = message.trim(); if (text) void contactSeller(text); }}>
              <label htmlFor="seller-message">Write a message</label>
              <textarea id="seller-message" value={message} maxLength={2000} onChange={(event) => setMessage(event.target.value)} placeholder="Ask about the Listing or suggest a meetup" />
              <button type="submit" disabled={sending || !message.trim()}>{sending ? "Sending…" : "Send message"}</button>
            </form>
          </section>}
        </article>
      </div>}
    </section>
  </main>;
}
