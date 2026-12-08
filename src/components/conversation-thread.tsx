"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { SiteWordmark } from "@/components/site-wordmark";
import { readJson } from "@/lib/read-json";
import type { ConversationDetails, ConversationMessage } from "@/lib/conversation-types";

export function ConversationThread({
  conversationId,
  initialDetails,
  initialMessages,
}: {
  conversationId: string;
  initialDetails?: ConversationDetails;
  initialMessages?: ConversationMessage[];
}) {
  const [details, setDetails] = useState<ConversationDetails | null>(initialDetails ?? null);
  const detailsRef = useRef<ConversationDetails | null>(initialDetails ?? null);
  const [messages, setMessages] = useState<ConversationMessage[]>(initialMessages ?? []);
  const messagesRef = useRef<ConversationMessage[]>(initialMessages ?? []);
  const inFlightRef = useRef(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(!initialDetails);
  const [sending, setSending] = useState(false);
  const appendMessages = useCallback((incoming: ConversationMessage[]) => {
    const known = new Set(messagesRef.current.map((message) => message.id));
    const additions = incoming.filter((message) => !known.has(message.id));
    if (additions.length === 0) return;
    const merged = [...messagesRef.current, ...additions].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
    messagesRef.current = merged;
    setMessages(merged);
  }, []);
  const replaceMessage = useCallback((temporaryId: string, saved: ConversationMessage) => {
    const merged = [...messagesRef.current.filter((message) => message.id !== temporaryId && message.id !== saved.id), saved]
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
    messagesRef.current = merged;
    setMessages(merged);
  }, []);
  const removeMessage = useCallback((id: string) => {
    const remaining = messagesRef.current.filter((message) => message.id !== id);
    messagesRef.current = remaining;
    setMessages(remaining);
  }, []);
  const refresh = useCallback(async (signal?: AbortSignal) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      const cursor = messagesRef.current.filter((message) => !message.pending).at(-1)?.id;
      const messagesFetch = fetch(`/api/conversations/${encodeURIComponent(conversationId)}/messages${cursor ? `?after=${encodeURIComponent(cursor)}` : ""}`, { signal });
      if (!detailsRef.current) {
        const [conversationResponse, messagesResponse] = await Promise.all([
          fetch(`/api/conversations/${encodeURIComponent(conversationId)}`, { signal }),
          messagesFetch,
        ]);
        const conversationPayload = await readJson<{ error?: string; conversation?: ConversationDetails }>(conversationResponse);
        const messagesPayload = await readJson<{ error?: string; messages?: ConversationMessage[] }>(messagesResponse);
        if (!conversationResponse.ok || !messagesResponse.ok) throw new Error(conversationPayload?.error ?? messagesPayload?.error ?? "Conversation could not be loaded.");
        if (!conversationPayload?.conversation) throw new Error("Conversation could not be loaded.");
        detailsRef.current = conversationPayload.conversation;
        setDetails(conversationPayload.conversation);
        appendMessages(messagesPayload?.messages ?? []);
      } else {
        const messagesResponse = await messagesFetch;
        const messagesPayload = await readJson<{ error?: string; messages?: ConversationMessage[] }>(messagesResponse);
        if (!messagesResponse.ok) throw new Error(messagesPayload?.error ?? "Conversation could not be loaded.");
        appendMessages(messagesPayload?.messages ?? []);
      }
      setError("");
    } finally {
      inFlightRef.current = false;
    }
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
    const temporaryId = `pending-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const optimistic: ConversationMessage = {
      id: temporaryId,
      body: message,
      senderId: detailsRef.current?.currentMemberId ?? "",
      createdAt: new Date().toISOString(),
      pending: true,
    };
    setSending(true);
    setError("");
    setDraft("");
    appendMessages([optimistic]);
    try {
      const response = await fetch(`/api/conversations/${encodeURIComponent(conversationId)}/messages`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ message }) });
      const payload = await readJson<{ error?: string; message?: ConversationMessage }>(response);
      if (!response.ok) throw new Error(payload?.error ?? "Message could not be sent.");
      if (!payload?.message) throw new Error("Message could not be sent.");
      replaceMessage(temporaryId, payload.message);
    } catch (reason) {
      removeMessage(temporaryId);
      setDraft(message);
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
      <div className="message-list" aria-live="polite">{messages.map((message) => <article className={`message-bubble ${message.senderId === details?.currentMemberId ? "message-own" : ""}`} key={message.id} aria-busy={message.pending || undefined}><p>{message.body}</p><time dateTime={message.createdAt}>{new Date(message.createdAt).toLocaleString()}</time></article>)}</div>
      <form className="message-composer" onSubmit={sendMessage}><label htmlFor="message-draft">Write a Message</label><textarea id="message-draft" value={draft} maxLength={2000} onChange={(event) => setDraft(event.target.value)} /><button type="submit" disabled={!draft.trim() || sending}>{sending ? "Sending…" : "Send Message"}</button></form>
    </section>
  </main>;
}
