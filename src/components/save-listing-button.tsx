"use client";

import { useState } from "react";
import { readJson } from "@/lib/read-json";

export function SaveListingButton({ listingId, initialSaved, className = "" }: { listingId: string; initialSaved: boolean; className?: string }) {
  const [saved, setSaved] = useState(initialSaved);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function toggle(event: React.MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (saving) return;
    const previous = saved;
    const next = !previous;
    setSaved(next);
    setSaving(true);
    setError("");
    try {
      const response = await fetch(next ? "/api/saved-listings" : `/api/saved-listings/${encodeURIComponent(listingId)}`, {
        method: next ? "POST" : "DELETE",
        ...(next ? { headers: { "content-type": "application/json" }, body: JSON.stringify({ listingId }) } : {}),
      });
      const payload = await readJson<{ error?: string }>(response);
      if (!response.ok) throw new Error(payload?.error ?? "Saved Listing could not be updated.");
    } catch (reason) {
      setSaved(previous);
      setError(reason instanceof Error ? reason.message : "Saved Listing could not be updated.");
    } finally {
      setSaving(false);
    }
  }

  return <span className={`save-listing-wrap ${className}`.trim()}>
    <button type="button" className="save-listing-button" aria-pressed={saved} aria-label={saved ? "Remove from saved" : "Save Listing"} disabled={saving} onClick={(event) => void toggle(event)}>
      <span aria-hidden="true">{saved ? "♥" : "♡"}</span><span>{saved ? "Saved" : "Save"}</span>
    </button>
    {error && <span className="save-listing-error" role="status">{error}</span>}
  </span>;
}
