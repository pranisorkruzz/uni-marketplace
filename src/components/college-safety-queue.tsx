"use client";

import { useEffect, useState } from "react";
import { readJsonOrThrow } from "@/lib/read-json";

type SafetyConversation = { id: string; safetyStatus: "FLAGGED" | "REPORTED"; safetyReason: string | null; safetySummary: string | null; listing: { title: string }; buyer: { id: string; name: string }; seller: { id: string; name: string }; messages: Array<{ id: string; body: string; createdAt: string; sender: { id: string; name: string } }> };

export function CollegeSafetyQueue() {
  const [items, setItems] = useState<SafetyConversation[]>([]);
  const [error, setError] = useState("");
  async function load() {
    const payload = await readJsonOrThrow<{ conversations: SafetyConversation[] }>(await fetch("/api/college-admin/safety"), "Safety reports could not be loaded.");
    setItems(payload.conversations);
  }
  useEffect(() => {
    let active = true;
    void fetch("/api/college-admin/safety").then((response) => readJsonOrThrow<{ conversations: SafetyConversation[] }>(response, "Safety reports could not be loaded."))
      .then((payload) => { if (active) setItems(payload.conversations); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Safety reports could not be loaded."); });
    return () => { active = false; };
  }, []);
  async function review(conversationId: string, action: "DISMISS" | "SUSPEND", memberId?: string) {
    if (action === "SUSPEND" && !window.confirm("Suspend this member's account? They will lose access while the College Admin reviews their account.")) return;
    try {
      await readJsonOrThrow(await fetch("/api/college-admin/safety", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ conversationId, action, memberId }) }), "Safety review could not be saved.");
      setError(""); await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Safety review could not be saved."); }
  }
  return <section className="college-safety-queue" aria-label="Conversation safety reports">
    <p className="section-kicker">MEMBER SAFETY</p><h2>Reported and flagged chats</h2>
    <p>Automated flags are suggestions for review. Read the chat before taking action.</p>
    {error && <p role="alert">{error}</p>}
    {!items.length && !error && <p>No chats need review.</p>}
    {items.map((item) => <article className="safety-review-card" key={item.id}>
      <div className="safety-review-heading"><div><span className={`status-pill ${item.safetyStatus === "REPORTED" ? "status-rejected" : "status-pending"}`}>{item.safetyStatus}</span><h3>{item.listing.title}</h3></div><p>{item.safetyReason}</p></div>
      <div className="safety-review-participants"><span>Buyer: {item.buyer.name}</span><span>Seller: {item.seller.name}</span></div>
      {item.safetySummary && <p className="safety-review-summary"><strong>AI summary (check against chat):</strong> {item.safetySummary}</p>}
      <details><summary>Read chat ({item.messages.length} messages)</summary><ol>{item.messages.map((message) => <li key={message.id}><strong>{message.sender.name}:</strong> {message.body}</li>)}</ol></details>
      <div className="safety-review-actions"><button className="button button-small button-dark" type="button" onClick={() => void review(item.id, "DISMISS")}>Dismiss</button><select aria-label={`Select member to suspend in ${item.listing.title}`} defaultValue="" onChange={(event) => { if (event.target.value) void review(item.id, "SUSPEND", event.target.value); }}><option value="">Suspend member…</option><option value={item.buyer.id}>{item.buyer.name}</option><option value={item.seller.id}>{item.seller.name}</option></select></div>
    </article>)}
  </section>;
}
