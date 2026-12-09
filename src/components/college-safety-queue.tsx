"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { readJsonOrThrow } from "@/lib/read-json";

const categories = [
  ["ALL", "All"], ["OFF_PLATFORM_CONTACT", "Off-platform contact"], ["ABUSIVE_LANGUAGE", "Rough / abusive language"],
  ["OFF_CAMPUS_MEETUP", "Off-campus meetup"], ["SCAM_UNSAFE_REQUEST", "Scam / unsafe request"], ["USER_REPORTED", "User reported"],
] as const;
type Flag = { id: string; body: string; createdAt: string; safetyCategory: string | null; safetyReason: string | null; sender: { id: string; name: string } };
type SafetyConversation = { id: string; safetyStatus: "FLAGGED" | "REPORTED" | "DISMISSED"; safetyReason: string | null; safetyUpdatedAt: string | null; listing: { title: string }; buyer: { id: string; name: string }; seller: { id: string; name: string }; messages: Flag[] };

export function CollegeSafetyQueue() {
  const [items, setItems] = useState<SafetyConversation[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [category, setCategory] = useState("ALL");
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    void fetch(`/api/college-admin/safety?category=${category}`).then((response) => readJsonOrThrow<{ conversations: SafetyConversation[]; counts: Record<string, number> }>(response, "Safety reports could not be loaded."))
      .then((data) => { if (active) { setItems(data.conversations); setCounts(data.counts); setError(""); } })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Safety reports could not be loaded."); });
    return () => { active = false; };
  }, [category]);
  const countFor = (key: string) => key === "ALL" ? Object.values(counts).reduce((sum, value) => sum + value, 0) : counts[key] ?? 0;
  return <section className="college-safety-queue" aria-label="Flagged messages">
    <p className="section-kicker">MEMBER SAFETY</p><h1>Flagged Messages</h1>
    <p>Automated flags are suggestions. Review the full chat before taking action.</p>
    <div className="safety-category-tabs" role="tablist" aria-label="Filter flagged messages">
      {categories.map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={category === key} className={category === key ? "is-active" : ""} onClick={() => setCategory(key)}>{label}<span>{countFor(key)}</span></button>)}
    </div>
    {error && <p role="alert">{error}</p>}
    {!items.length && !error && <p>No chats need review in this category.</p>}
    <div className="safety-review-list">{items.map((item) => <article className="safety-review-card" key={item.id}>
      <div className="safety-review-heading"><div><span className={`status-pill ${item.safetyStatus === "REPORTED" ? "status-rejected" : "status-pending"}`}>{item.safetyStatus === "REPORTED" ? "USER REPORTED" : "AI FLAGGED"}</span><h2>{item.listing.title}</h2></div><p>{item.safetyReason}</p></div>
      <div className="safety-review-participants"><span>Buyer: {item.buyer.name}</span><span>Seller: {item.seller.name}</span></div>
      <p>{item.messages.length} flagged message{item.messages.length === 1 ? "" : "s"}</p>
      <Link className="button button-small button-dark" href={`/college-admin/safety/${item.id}`}>Review chat history</Link>
    </article>)}</div>
  </section>;
}
