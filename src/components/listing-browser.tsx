"use client";

import Link from "next/link";
import Image from "next/image";
import { FormEvent, useEffect, useRef, useState } from "react";
import type { ListingCondition } from "@/types/db";
import { formatListingPrice, listingConditionLabels } from "@/lib/listing-format";
import { ListingNotice } from "@/components/listing-notice";
import { SaveListingButton } from "@/components/save-listing-button";

type Category = { id: string; name: string };
type ListingSummary = {
  id: string;
  title: string;
  price: number;
  condition: ListingCondition;
  photos: string[];
  category: Category;
  member: { name: string };
  isSaved: boolean;
};

export function ListingBrowser({
  initialCategories,
  initialListings,
}: {
  initialCategories?: Category[];
  initialListings?: ListingSummary[];
}) {
  const hasInitial = initialListings !== undefined;
  const skipInitialFetch = useRef(hasInitial);
  const [categories, setCategories] = useState<Category[]>(initialCategories ?? []);
  const [listings, setListings] = useState<ListingSummary[]>(initialListings ?? []);
  const [keyword, setKeyword] = useState("");
  const [category, setCategory] = useState("");
  const [condition, setCondition] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [submittedFilters, setSubmittedFilters] = useState("");
  const [loading, setLoading] = useState(!hasInitial);
  const [error, setError] = useState("");
  const [unauthorized, setUnauthorized] = useState(false);

  useEffect(() => {
    if (skipInitialFetch.current) {
      skipInitialFetch.current = false;
      return;
    }
    const controller = new AbortController();
    async function loadListings() {
      setLoading(true);
      setError("");
      setUnauthorized(false);
      try {
        const response = await fetch(`/api/listings${submittedFilters ? `?${submittedFilters}` : ""}`, { signal: controller.signal });
        const payload = await response.json();
        if (!response.ok) {
          setUnauthorized(response.status === 401 || response.status === 403);
          throw new Error(payload.error ?? "Listings could not be loaded.");
        }
        setCategories(payload.categories);
        setListings(payload.listings);
      } catch (loadError) {
        if (!controller.signal.aborted) setError(loadError instanceof Error ? loadError.message : "Listings could not be loaded.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void loadListings();
    return () => controller.abort();
  }, [submittedFilters]);

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams();
    if (keyword.trim()) params.set("q", keyword.trim());
    if (category) params.set("category", category);
    if (condition) params.set("condition", condition);
    if (minPrice) params.set("minPrice", minPrice);
    if (maxPrice) params.set("maxPrice", maxPrice);
    setSubmittedFilters(params.toString());
  }

  return (
    <>
      <form className="listing-filters" onSubmit={applyFilters}>
        <label className="listing-search">Search Listings<input name="q" type="search" placeholder="Try “textbook” or “bike”" value={keyword} onChange={(event) => setKeyword(event.target.value)} /></label>
        <label>Category<select value={category} onChange={(event) => setCategory(event.target.value)}><option value="">All Categories</option>{categories.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
        <label>Condition<select value={condition} onChange={(event) => setCondition(event.target.value)}><option value="">Any condition</option>{Object.entries(listingConditionLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
        <fieldset><legend>Price (NPR)</legend><label><span className="sr-only">Minimum price</span><input min="0" type="number" inputMode="numeric" placeholder="Min" value={minPrice} onChange={(event) => setMinPrice(event.target.value)} /></label><span aria-hidden="true">–</span><label><span className="sr-only">Maximum price</span><input min="0" type="number" inputMode="numeric" placeholder="Max" value={maxPrice} onChange={(event) => setMaxPrice(event.target.value)} /></label></fieldset>
        <button className="button button-small" type="submit">Find Listings <span aria-hidden="true">↗</span></button>
      </form>
      {error && <ListingNotice message={error} unauthorized={unauthorized} />}
      {loading && <p className="listing-status" role="status">Finding good things…</p>}
      {!loading && !error && listings.length === 0 && <div className="listing-empty"><p className="section-kicker">NOTHING ON THE BOARD YET</p><h2>Try another search.</h2><p>Adjust a filter or check back when your College adds more Listings.</p></div>}
      {!loading && !error && listings.length > 0 && <div className="listing-grid" aria-live="polite">{listings.map((listing, index) => <article className="browse-listing-card" key={listing.id}>
        <SaveListingButton className="browse-save-control" listingId={listing.id} initialSaved={listing.isSaved} />
        <Link className="browse-listing-card-link" href={`/listings/${listing.id}`}>
          {listing.photos[0] ? <Image src={listing.photos[0]} alt={listing.title} width={1280} height={960} preload={index < 2} /> : <div className="listing-photo-placeholder" aria-hidden="true">CM</div>}
          <div className="browse-listing-copy"><span className="listing-category-label">{listing.category.name}</span><h2>{listing.title}</h2><p>{listingConditionLabels[listing.condition]} <span aria-hidden="true">·</span> {listing.member.name}</p><strong>{formatListingPrice(listing.price)}</strong></div>
        </Link>
      </article>)}</div>}
    </>
  );
}
