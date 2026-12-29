"use client";

import { useEffect, useState, type FormEvent } from "react";
import Image from "next/image";
import { formatListingPrice, listingConditionLabels } from "@/lib/listing-format";
import { readJsonOrThrow } from "@/lib/read-json";

type Counts = { counts: { colleges: number; members: number; listings: number }; active: { colleges: number; members: number; listings: number } };
type Category = { id: string; name: string; slug: string; listingCount: number };
type Member = {
  id: string; name: string; email: string; status: string; statusReason: string | null;
  studentId: string | null; departmentBatch: string | null; college: { id: string; name: string; slug: string; status: string } | null;
};
type Listing = {
  id: string; title: string; description: string; price: number; condition: string; status: string; reviewReason: string | null;
  photos: string[]; meetupSpot: string | null; createdAt: string;
  college: { id: string; name: string }; member: { id: string; name: string; email: string; status: string }; category: { id: string; name: string };
};
const readJson = readJsonOrThrow;

const statusLabel = (status: string) => status.replaceAll("_", " ").toLowerCase();

export function PlatformOverview({ initialOverview }: { initialOverview?: Counts }) {
  const [overview, setOverview] = useState<Counts | null>(initialOverview ?? null);
  const [message, setMessage] = useState("");

  async function load() {
    try {
      setOverview(await readJson<Counts>(await fetch("/api/platform/overview"), "Platform counts could not be loaded."));
      setMessage("");
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "Platform counts could not be loaded."); }
  }
  useEffect(() => {
    if (initialOverview) return;
    let current = true;
    fetch("/api/platform/overview")
      .then((response) => readJson<Counts>(response, "Platform counts could not be loaded."))
      .then((data) => { if (!current) return; setOverview(data); setMessage(""); })
      .catch((reason: unknown) => { if (current) setMessage(reason instanceof Error ? reason.message : "Platform counts could not be loaded."); });
    return () => { current = false; };
  }, [initialOverview]);

  return <section className="admin-queue">
    <div className="admin-queue-heading"><div><p className="section-kicker">PLATFORM OVERVIEW</p><h1>Everything, at a glance.</h1></div><button className="button button-dark button-small" type="button" onClick={() => void load()}>Refresh</button></div>
    {message && <p className="form-server-error" role="alert">{message}</p>}
    <div className="admin-stats">
      <article className="admin-stat"><span>Colleges</span><strong>{overview?.counts.colleges ?? "—"}</strong><p>{overview ? `${overview.active.colleges} active` : "Loading…"}</p></article>
      <article className="admin-stat"><span>Members</span><strong>{overview?.counts.members ?? "—"}</strong><p>{overview ? `${overview.active.members} active` : "Loading…"}</p></article>
      <article className="admin-stat"><span>Listings</span><strong>{overview?.counts.listings ?? "—"}</strong><p>{overview ? `${overview.active.listings} available` : "Loading…"}</p></article>
    </div>
  </section>;
}

export function PlatformCategoryManager() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [newName, setNewName] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  async function load() {
    try {
      const data = await readJson<{ categories: Category[] }>(await fetch("/api/platform/categories"), "Default Categories could not be loaded.");
      setCategories(data.categories);
      setDrafts(Object.fromEntries(data.categories.map((category) => [category.id, category.name])));
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "Default Categories could not be loaded."); }
  }
  useEffect(() => {
    let current = true;
    fetch("/api/platform/categories")
      .then((response) => readJson<{ categories: Category[] }>(response, "Default Categories could not be loaded."))
      .then((data) => {
        if (!current) return;
        setCategories(data.categories);
        setDrafts(Object.fromEntries(data.categories.map((category) => [category.id, category.name])));
      })
      .catch((reason: unknown) => { if (current) setMessage(reason instanceof Error ? reason.message : "Default Categories could not be loaded."); });
    return () => { current = false; };
  }, []);

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy("add"); setMessage("");
    try {
      const data = await readJson<{ category: Category }>(await fetch("/api/platform/categories", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: newName }) }), "Default Category could not be added.");
      setMessage(`Added default Category ${data.category.name}.`);
      setNewName("");
      await load();
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "Default Category could not be added."); }
    finally { setBusy(null); }
  }

  async function rename(category: Category) {
    setBusy(category.id); setMessage("");
    try {
      await readJson(await fetch("/api/platform/categories", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ categoryId: category.id, name: drafts[category.id] ?? category.name }) }), "Default Category could not be renamed.");
      setMessage(`Renamed default Category to ${drafts[category.id]}.`);
      await load();
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "Default Category could not be renamed."); }
    finally { setBusy(null); }
  }

  async function remove(category: Category) {
    if (!window.confirm(`Delete the default Category “${category.name}”?`)) return;
    setBusy(category.id); setMessage("");
    try {
      await readJson(await fetch("/api/platform/categories", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ categoryId: category.id }) }), "Default Category could not be deleted.");
      setMessage(`Deleted default Category ${category.name}.`);
      await load();
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "Default Category could not be deleted."); }
    finally { setBusy(null); }
  }

  return <section className="admin-queue admin-queue--compact">
    <div className="admin-queue-heading"><div><p className="section-kicker">DEFAULT CATEGORIES</p><h2>Global Category library</h2><p>Every College sees these Categories. Custom Categories created by Members stay scoped to their own College.</p></div></div>
    {message && <p className="form-server-error" role="status">{message}</p>}
    <form className="admin-inline-form" onSubmit={add}>
      <input aria-label="New default Category name" placeholder="New default Category" value={newName} onChange={(event) => setNewName(event.target.value)} required minLength={2} maxLength={60} />
      <button className="button button-dark button-small" disabled={busy === "add"}>{busy === "add" ? "Adding…" : "Add Category"}</button>
    </form>
    {categories.length === 0 ? <p>No default Categories yet.</p> : <div className="admin-college-list admin-college-list--compact">{categories.map((category) => <article className="admin-college-card" key={category.id}>
      <div className="admin-college-title"><div><h2>{category.name}</h2><p>{category.listingCount} {category.listingCount === 1 ? "Listing" : "Listings"} use this Category across the platform.</p></div><span className="status-pill status-active">Global</span></div>
      <div className="admin-inline-form">
        <input aria-label={`Rename ${category.name}`} value={drafts[category.id] ?? category.name} onChange={(event) => setDrafts({ ...drafts, [category.id]: event.target.value })} maxLength={60} minLength={2} />
        <button className="button button-small button-dark" type="button" disabled={busy === category.id || (drafts[category.id] ?? category.name).trim() === category.name} onClick={() => void rename(category)}>Rename</button>
        <button className="button button-small" type="button" disabled={busy === category.id || category.listingCount > 0} onClick={() => void remove(category)}>Delete</button>
      </div>
      {category.listingCount > 0 && <p className="admin-reason">Deleting is blocked while Listings use this Category.</p>}
    </article>)}</div>}
  </section>;
}

export function PlatformMemberModeration() {
  const [members, setMembers] = useState<Member[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  async function load() {
    try { const data = await readJson<{ members: Member[] }>(await fetch("/api/platform/members"), "Members could not be loaded."); setMembers(data.members); }
    catch (reason) { setMessage(reason instanceof Error ? reason.message : "Members could not be loaded."); }
  }
  useEffect(() => {
    let current = true;
    fetch("/api/platform/members")
      .then((response) => readJson<{ members: Member[] }>(response, "Members could not be loaded."))
      .then((data) => { if (current) setMembers(data.members); })
      .catch((reason: unknown) => { if (current) setMessage(reason instanceof Error ? reason.message : "Members could not be loaded."); });
    return () => { current = false; };
  }, []);

  async function act(member: Member, action: "SUSPEND" | "REMOVE") {
    const reason = window.prompt(`${action === "SUSPEND" ? "Suspension" : "Removal"} reason (optional):`, "");
    if (reason === null) return;
    setBusy(member.id); setMessage("");
    try {
      await readJson(await fetch("/api/platform/members", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ memberId: member.id, action, reason }) }), "Member could not be moderated.");
      setMessage(`${action === "SUSPEND" ? "Suspended" : "Removed"} ${member.name}.`);
      await load();
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "Member could not be moderated."); }
    finally { setBusy(null); }
  }

  return <section className="admin-queue admin-queue--compact">
    <div className="admin-queue-heading"><div><p className="section-kicker">PLATFORM MEMBERS</p><h2>Member moderation</h2><p>Inspect and moderate any Member across every College.</p></div><button className="button button-dark button-small" type="button" onClick={() => void load()}>Refresh</button></div>
    {message && <p className="form-server-error" role="status">{message}</p>}
    {members.length === 0 ? <p>No Members have signed up yet.</p> : <div className="admin-college-list admin-college-list--compact">{members.map((member) => <article className="admin-college-card" key={member.id}>
      <div className="admin-college-title"><div><span className={`status-pill status-${member.status.toLowerCase()}`}>{statusLabel(member.status)}</span><h2>{member.name}</h2><p>{member.email} · {member.college?.name ?? "No College"}</p></div></div>
      <p className="admin-contact"><strong>Student ID:</strong> {member.studentId ?? "—"} · <strong>Department / Batch:</strong> {member.departmentBatch ?? "—"} · <strong>College:</strong> {member.college ? `${member.college.name} (${statusLabel(member.college.status)})` : "—"}</p>
      {member.statusReason && <p className="admin-reason">Reason: {member.statusReason}</p>}
      <div className="admin-actions">
        {member.status !== "SUSPENDED" && member.status !== "REMOVED" && <button className="button button-small" type="button" disabled={busy === member.id} onClick={() => void act(member, "SUSPEND")}>Suspend</button>}
        {member.status !== "REMOVED" && <button className="button button-small button-dark" type="button" disabled={busy === member.id} onClick={() => void act(member, "REMOVE")}>Remove</button>}
      </div>
    </article>)}</div>}
  </section>;
}

export function PlatformListingModeration() {
  const [listings, setListings] = useState<Listing[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  async function load() {
    try { const data = await readJson<{ listings: Listing[] }>(await fetch("/api/platform/listings"), "Listings could not be loaded."); setListings(data.listings); }
    catch (reason) { setMessage(reason instanceof Error ? reason.message : "Listings could not be loaded."); }
  }
  useEffect(() => {
    let current = true;
    fetch("/api/platform/listings")
      .then((response) => readJson<{ listings: Listing[] }>(response, "Listings could not be loaded."))
      .then((data) => { if (current) setListings(data.listings); })
      .catch((reason: unknown) => { if (current) setMessage(reason instanceof Error ? reason.message : "Listings could not be loaded."); });
    return () => { current = false; };
  }, []);

  async function act(listing: Listing, action: "SUSPEND" | "REMOVE") {
    const reason = window.prompt(`${action === "SUSPEND" ? "Suspension" : "Removal"} reason (optional):`, "");
    if (reason === null) return;
    setBusy(listing.id); setMessage("");
    try {
      await readJson(await fetch("/api/platform/listings", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ listingId: listing.id, action, reason }) }), "Listing could not be moderated.");
      setMessage(`${action === "SUSPEND" ? "Suspended" : "Removed"} ${listing.title}.`);
      await load();
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "Listing could not be moderated."); }
    finally { setBusy(null); }
  }

  return <section className="admin-queue">
    <div className="admin-queue-heading"><div><p className="section-kicker">PLATFORM LISTINGS</p><h2>Listing moderation</h2><p>Inspect and remove any Listing across every College.</p></div><button className="button button-dark button-small" type="button" onClick={() => void load()}>Refresh</button></div>
    {message && <p className="form-server-error" role="status">{message}</p>}
    {listings.length === 0 ? <p>No Listings have been posted yet.</p> : <div className="admin-college-list">{listings.map((listing) => <article className="admin-college-card" key={listing.id}>
      <div className="admin-college-title"><div><span className={`status-pill status-${listing.status.toLowerCase()}`}>{statusLabel(listing.status)}</span><h2>{listing.title}</h2><p>{listing.college.name} · {listing.category.name} · {formatListingPrice(listing.price)}</p></div></div>
      {listing.photos.length > 0 ? <div className="platform-listing-photos" aria-label={`${listing.title} photos`}>
        {listing.photos.map((photo, index) => <a key={`${photo}-${index}`} href={photo} target="_blank" rel="noreferrer" aria-label={`Open ${listing.title}, photo ${index + 1}`}>
          <Image src={photo} alt={`${listing.title}, photo ${index + 1}`} width={320} height={240} />
        </a>)}
      </div> : <p className="platform-listing-no-photos">No photos uploaded</p>}
      <div className="platform-listing-details">
        <p className="platform-listing-description">{listing.description}</p>
        <p className="admin-contact"><strong>Member:</strong> {listing.member.name} ({listing.member.email}) · <strong>Member status:</strong> {statusLabel(listing.member.status)} · <strong>Condition:</strong> {listingConditionLabels[listing.condition as keyof typeof listingConditionLabels] ?? listing.condition}</p>
        <p className="admin-contact"><strong>Posted:</strong> {new Date(listing.createdAt).toLocaleString()} {listing.meetupSpot && <>· <strong>Meetup spot:</strong> {listing.meetupSpot}</>}</p>
      </div>
      {listing.reviewReason && <p className="admin-reason">Reason: {listing.reviewReason}</p>}
      <div className="admin-actions">
        {["PENDING", "AVAILABLE", "RESERVED"].includes(listing.status) && <button className="button button-small" type="button" disabled={busy === listing.id} onClick={() => void act(listing, "SUSPEND")}>Suspend</button>}
        {listing.status !== "REMOVED" && <button className="button button-small button-dark" type="button" disabled={busy === listing.id} onClick={() => void act(listing, "REMOVE")}>Remove</button>}
      </div>
    </article>)}</div>}
  </section>;
}
