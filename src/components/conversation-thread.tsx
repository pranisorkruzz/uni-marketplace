"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { SiteWordmark } from "@/components/site-wordmark";

type Message = { id: string; body: string; senderId: string; createdAt: string };
type Details = { listing: { title: string; id: string }; otherParticipant: { name: string }; currentMemberId: string };

export function ConversationThread({ conversationId }: { conversationId: string }) {
  const [details, setDetails] = useState<Details | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const messagesRef = useRef<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const appendMessages = useCallback((incoming: Message[]) => {
    const known = new Set(messagesRef.current.map((message) => message.id));
    const additions = incoming.filter((message) => !known.has(message.id));
    if (additions.length === 0) return;
    const merged = [...messagesRef.current, ...additions].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
    messagesRef.current = merged;
    setMessages(merged);
  }, []);
  const refresh = useCallback(async (signal?: AbortSignal) => {
    const cursor = messagesRef.current.at(-1)?.id;
    const [conversationResponse, messagesResponse] = await Promise.all([
      fetch(`/api/conversations/${encodeURIComponent(conversationId)}`, { signal }),
      fetch(`/api/conversations/${encodeURIComponent(conversationId)}/messages${cursor ? `?after=${encodeURIComponent(cursor)}` : ""}`, { signal }),
    ]);
    const conversationPayload = await conversationResponse.json();
    const messagesPayload = await messagesResponse.json();
    if (!conversationResponse.ok || !messagesResponse.ok) throw new Error(conversationPayload.error ?? messagesPayload.error ?? "Conversation could not be loaded.");
    setDetails(conversationPayload.conversation);
    appendMessages(messagesPayload.messages);
  }, [appendMessages, conversationId]);

  useEffect(() => {
    const controller = new AbortController();
    const poll = () => void refresh(controller.signal).catch((reason: unknown) => {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Conversation could not be loaded.");
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    poll();
    const interval = window.setInterval(poll, 3000);
    return () => { controller.abort(); window.clearInterval(interval); };
  }, [refresh]);

  async function sendMessage(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = draft.trim();
    if (!message || sending) return;
    setSending(true);
    setError("");
    try {
      const response = await fetch(`/api/conversations/${encodeURIComponent(conversationId)}/messages`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ message }) });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Message could not be sent.");
      appendMessages([payload.message]);
      setDraft("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Message could not be sent.");
    } finally { setSending(false); }
  }

  return <main className="browse-page messages-page">
    <header className="browse-header"><SiteWordmark /><nav aria-label="Marketplace navigation"><Link href="/messages">Inbox</Link><Link href="/browse">Browse Listings</Link></nav></header>
    <section className="conversation-thread">
      <Link className="back-to-market" href="/messages">← All Conversations</Link>
      {details && <div className="conversation-thread-heading"><p className="section-kicker">Conversation with {details.otherParticipant.name}</p><h1>{details.listing.title}</h1><Link href={`/listings/${encodeURIComponent(details.listing.id)}`}>View Listing</Link></div>}
      {loading && <p role="status">Loading Messages…</p>}
      {error && <p className="listing-form-error" role="alert">{error}</p>}
      <div className="message-list" aria-live="polite">{messages.map((message) => <article className={`message-bubble ${message.senderId === details?.currentMemberId ? "message-own" : ""}`} key={message.id}><p>{message.body}</p><time dateTime={message.createdAt}>{new Date(message.createdAt).toLocaleString()}</time></article>)}</div>
      <form className="message-composer" onSubmit={sendMessage}><label htmlFor="message-reply">Write a reply</label><textarea id="message-reply" value={draft} maxLength={2000} onChange={(event) => setDraft(event.target.value)} /><button type="submit" disabled={!draft.trim() || sending}>{sending ? "Sending…" : "Send message"}</button></form>
    </section>
  </main>;
}
