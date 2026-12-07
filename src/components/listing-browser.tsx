"use client";

import Link from "next/link";
import Image from "next/image";
import { FormEvent, useEffect, useState } from "react";

type Category = { id: string; name: string };
type ListingSummary = {
  id: string;
  title: string;
  price: number;
  condition: "NEW" | "LIKE_NEW" | "GOOD" | "FAIR";
  photos: string[];
  category: Category;
  seller: { name: string };
};

const conditionLabels: Record<ListingSummary["condition"], string> = { NEW: "New", LIKE_NEW: "Like New", GOOD: "Good", FAIR: "Fair" };
const money = (price: number) => `NPR ${price.toLocaleString("en-NP")}`;

export function ListingBrowser() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [listings, setListings] = useState<ListingSummary[]>([]);
  const [keyword, setKeyword] = useState("");
  const [category, setCategory] = useState("");
  const [condition, setCondition] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [submittedFilters, setSubmittedFilters] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [unauthorized, setUnauthorized] = useState(false);

  useEffect(() => {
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
        <label>Condition<select value={condition} onChange={(event) => setCondition(event.target.value)}><option value="">Any condition</option><option value="NEW">New</option><option value="LIKE_NEW">Like New</option><option value="GOOD">Good</option><option value="FAIR">Fair</option></select></label>
        <fieldset><legend>Price (NPR)</legend><label><span className="sr-only">Minimum price</span><input min="0" type="number" inputMode="numeric" placeholder="Min" value={minPrice} onChange={(event) => setMinPrice(event.target.value)} /></label><span aria-hidden="true">–</span><label><span className="sr-only">Maximum price</span><input min="0" type="number" inputMode="numeric" placeholder="Max" value={maxPrice} onChange={(event) => setMaxPrice(event.target.value)} /></label></fieldset>
        <button className="button button-small" type="submit">Find Listings <span aria-hidden="true">↗</span></button>
      </form>
      {error && <div className="listing-notice" role="alert"><p>{error}</p>{unauthorized && <Link className="button button-small" href="/login">Log in as a Member</Link>}</div>}
      {loading && <p className="listing-status" role="status">Finding good things…</p>}
      {!loading && !error && listings.length === 0 && <div className="listing-empty"><p className="section-kicker">NOTHING ON THE BOARD YET</p><h2>Try another search.</h2><p>Adjust a filter or check back when your College adds more Listings.</p></div>}
      {!loading && !error && listings.length > 0 && <div className="listing-grid" aria-live="polite">{listings.map((listing) => <Link className="browse-listing-card" href={`/listings/${listing.id}`} key={listing.id}>
        {listing.photos[0] ? <Image src={listing.photos[0]} alt={listing.title} width={1280} height={960} /> : <div className="listing-photo-placeholder" aria-hidden="true">CM</div>}
        <div className="browse-listing-copy"><span className="listing-category-label">{listing.category.name}</span><h2>{listing.title}</h2><p>{conditionLabels[listing.condition]} <span aria-hidden="true">·</span> {listing.seller.name}</p><strong>{money(listing.price)}</strong></div>
      </Link>)}</div>}
    </>
  );
}
