"use client";

import { useEffect, useState } from "react";
import { readJsonOrThrow } from "@/lib/read-json";

type Category = { id: string; name: string; listingCount: number };

const readJson = readJsonOrThrow;

export function CollegeCategoryManager() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  async function load() {
    const data = await readJson<{ categories: Category[] }>(await fetch("/api/college-admin/categories"), "Categories could not be loaded.");
    setCategories(data.categories);
    setDrafts(Object.fromEntries(data.categories.map((category) => [category.id, category.name])));
  }
  useEffect(() => {
    void fetch("/api/college-admin/categories")
      .then((response) => readJson<{ categories: Category[] }>(response, "Categories could not be loaded."))
      .then((data) => { setCategories(data.categories); setDrafts(Object.fromEntries(data.categories.map((category) => [category.id, category.name]))); })
      .catch((reason: unknown) => setMessage(reason instanceof Error ? reason.message : "Categories could not be loaded."));
  }, []);

  async function rename(category: Category) {
    setBusy(category.id); setMessage("");
    try {
      const data = await readJson<{ category: { name: string } }>(await fetch("/api/college-admin/categories", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ categoryId: category.id, name: drafts[category.id] ?? category.name }) }), "Category could not be renamed.");
      setMessage(`Renamed Category to ${data.category.name}.`);
      await load();
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "Category could not be renamed."); }
    finally { setBusy(null); }
  }

  async function remove(category: Category) {
    if (!window.confirm(`Delete the Category “${category.name}”?`)) return;
    setBusy(category.id); setMessage("");
    try {
      await readJson(await fetch("/api/college-admin/categories", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ categoryId: category.id }) }), "Category could not be deleted.");
      setMessage(`Deleted Category ${category.name}.`);
      await load();
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "Category could not be deleted."); }
    finally { setBusy(null); }
  }

  return <section className="admin-queue">
    <div className="admin-queue-heading"><div><p className="section-kicker">COLLEGE CATEGORIES</p><h2>Category cleanup</h2><p>Rename or delete custom Categories that belong to your College. Default Categories are managed by the Platform Admin.</p></div></div>
    {message && <p className="form-server-error" role="status">{message}</p>}
    {categories.length === 0 ? <p>Your College has no custom Categories yet. Members create them when they post a Listing.</p> : <div className="admin-college-list">{categories.map((category) => <article className="admin-college-card" key={category.id}>
      <div className="admin-college-title"><div><h2>{category.name}</h2><p>{category.listingCount} {category.listingCount === 1 ? "Listing" : "Listings"} use this Category.</p></div><span className={`status-pill status-${category.listingCount ? "active" : "pending"}`}>{category.listingCount ? "In use" : "Unused"}</span></div>
      <div className="admin-inline-form">
        <input aria-label={`Rename ${category.name}`} value={drafts[category.id] ?? category.name} onChange={(event) => setDrafts({ ...drafts, [category.id]: event.target.value })} maxLength={60} minLength={2} />
        <button className="button button-small button-dark" type="button" disabled={busy === category.id || (drafts[category.id] ?? category.name).trim() === category.name} onClick={() => void rename(category)}>Rename</button>
        <button className="button button-small" type="button" disabled={busy === category.id || category.listingCount > 0} onClick={() => void remove(category)}>Delete</button>
      </div>
      {category.listingCount > 0 && <p className="admin-reason">Deleting is blocked while Listings still use this Category.</p>}
    </article>)}</div>}
  </section>;
}
