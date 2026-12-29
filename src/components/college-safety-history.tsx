"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { readJsonOrThrow } from "@/lib/read-json";

type SafetyMessage = { id: string; body: string; createdAt: string; safetyCategory: string | null; safetyReason: string | null; safetyDismissedAt: string | null; sender: { id: string; name: string } };
type Conversation = { id: string; safetyStatus: string; safetyReason: string | null; listing: { title: string }; buyer: { id: string; name: string }; seller: { id: string; name: string }; messages: SafetyMessage[] };

const categoryNames: Record<string, string> = { OFF_PLATFORM_CONTACT: "Off-platform contact", ABUSIVE_LANGUAGE: "Rough / abusive language", OFF_CAMPUS_MEETUP: "Off-campus meetup", SCAM_UNSAFE_REQUEST: "Scam / unsafe request", USER_REPORTED: "User reported" };

export function CollegeSafetyHistory({ conversationId }: { conversationId: string }) {
  const router = useRouter();
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void fetch(`/api/college-admin/safety?conversationId=${encodeURIComponent(conversationId)}`).then((response) => readJsonOrThrow<{ conversation: Conversation }>(response, "Chat history could not be loaded."))
      .then(({ conversation: result }) => { setConversation(result); setTimeout(() => document.getElementById("flagged-message")?.scrollIntoView({ behavior: "smooth", block: "center" }), 0); })
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Chat history could not be loaded."));
  }, [conversationId]);
  async function review(action: "DISMISS" | "SUSPEND", memberId?: string) {
    if (action === "SUSPEND" && !window.confirm("Suspend this member's account while the College Admin reviews it?")) return;
    setBusy(true);
    try {
      await readJsonOrThrow(await fetch("/api/college-admin/safety", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ conversationId, action, memberId }) }), "Safety review could not be saved.");
      setError(""); router.push("/college-admin/safety"); router.refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Safety review could not be saved."); setBusy(false); }
  }
  if (error && !conversation) return <main className="admin-queue"><p role="alert">{error}</p><Link href="/college-admin/safety">Back to Flagged Messages</Link></main>;
  if (!conversation) return <main className="admin-queue"><p>Loading chat history…</p></main>;
  const activeFlags = conversation.messages.filter((message) => message.safetyCategory && !message.safetyDismissedAt);
  const flaggedIds = new Set(activeFlags.map((message) => message.id));
  const firstFlaggedId = activeFlags[0]?.id;
  return <main className="admin-queue safety-history">
    <Link href="/college-admin/safety">← Back to Flagged Messages</Link>
    <p className="section-kicker">MEMBER SAFETY REVIEW</p><h1>{conversation.listing.title}</h1>
    <p>Buyer: {conversation.buyer.name} · Seller: {conversation.seller.name}</p>
    <p>Read the messages in context. An automated flag is a prompt to review, not a conclusion.</p>
    <ol className="safety-history-messages">{conversation.messages.map((message) => <li id={message.id === firstFlaggedId ? "flagged-message" : undefined} className={flaggedIds.has(message.id) ? "is-flagged" : ""} key={message.id}>
      <div><strong>{message.sender.name}</strong><time dateTime={message.createdAt}>{new Date(message.createdAt).toLocaleString()}</time></div>
      <p>{message.body}</p>
      {flaggedIds.has(message.id) && <p className="safety-message-flag"><strong>{categoryNames[message.safetyCategory!]}</strong>{message.safetyReason ? ` · ${message.safetyReason}` : ""}</p>}
    </li>)}</ol>
    {error && <p role="alert">{error}</p>}
    {activeFlags.length > 0 || conversation.safetyStatus === "REPORTED" ? <div className="safety-review-actions"><button disabled={busy} className="button button-small button-dark" type="button" onClick={() => void review("DISMISS")}>Dismiss flags</button>
      <label>Suspend member <select disabled={busy} defaultValue="" onChange={(event) => { if (event.target.value) void review("SUSPEND", event.target.value); }}><option value="">Choose participant…</option><option value={conversation.buyer.id}>{conversation.buyer.name}</option><option value={conversation.seller.id}>{conversation.seller.name}</option></select></label>
    </div> : <p>All flags for this conversation have been dismissed.</p>}
  </main>;
}
