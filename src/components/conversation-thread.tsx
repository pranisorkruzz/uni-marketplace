"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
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
  const [loading, setLoading] = useState(!initialDetails || initialMessages === undefined);
  const [sending, setSending] = useState(false);
  const [safetyNotice, setSafetyNotice] = useState("");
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

  const hasCompleteInitial = initialDetails !== undefined && initialMessages !== undefined;

  useEffect(() => {
    const controller = new AbortController();
    const poll = () => {
      if (document.visibilityState === "hidden") return;
      void refresh(controller.signal).catch((reason: unknown) => {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Conversation could not be loaded.");
      }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    };
    if (!hasCompleteInitial) poll();
    const interval = window.setInterval(poll, 5000);
    const onVisibility = () => { if (document.visibilityState === "visible") poll(); };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", onVisibility);
    return () => {
      controller.abort();
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", onVisibility);
    };
  }, [hasCompleteInitial, refresh]);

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

  async function safetyAction(action: "REPORT" | "BLOCK") {
    if (action === "BLOCK" && !window.confirm("Block this member? You will not be able to send messages in this conversation.")) return;
    setError("");
    try {
      const response = await fetch(`/api/conversations/${encodeURIComponent(conversationId)}/safety`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action }) });
      const payload = await readJson<{ error?: string }>(response);
      if (!response.ok) throw new Error(payload?.error ?? "This action could not be completed.");
      setSafetyNotice(action === "REPORT" ? "Report sent to your College Admin for review." : "Member blocked. You cannot send more messages in this conversation.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "This action could not be completed."); }
  }

  return <div className="conversation-thread">
      <Link className="inbox-mobile-back" href="/messages">← Back to Inbox</Link>
      {details && <div className="conversation-thread-heading"><div><p className="section-kicker">CONVERSATION WITH</p><h1>{details.otherParticipant.name}</h1><p className="thread-listing-title">{details.listing.title}</p></div><Link className="thread-listing-link" href={`/listings/${encodeURIComponent(details.listing.id)}`}>View listing ↗</Link></div>}
      <aside className="chat-safety-panel"><p>Meet in a public place on campus. College Admins may review reported or automatically flagged chats. You can report a concern or block this member at any time.</p><div><button type="button" onClick={() => void safetyAction("REPORT")}>Report chat</button><button type="button" onClick={() => void safetyAction("BLOCK")}>Block member</button></div>{safetyNotice && <p role="status">{safetyNotice}</p>}</aside>
      {loading && <p role="status">Loading Messages…</p>}
      {error && <p className="listing-form-error" role="alert">{error}</p>}
      <div className="message-list" aria-live="polite">{messages.map((message) => <article className={`message-bubble ${message.senderId === details?.currentMemberId ? "message-own" : ""}`} key={message.id} aria-busy={message.pending || undefined}><p>{message.body}</p><time dateTime={message.createdAt}>{new Date(message.createdAt).toLocaleString()}</time></article>)}</div>
      <form className="message-composer" onSubmit={sendMessage}><label htmlFor="message-draft">Write a Message</label><textarea id="message-draft" value={draft} maxLength={2000} onChange={(event) => setDraft(event.target.value)} /><button type="submit" disabled={!draft.trim() || sending || safetyNotice.startsWith("Member blocked")}>{sending ? "Sending…" : "Send Message"}</button></form>
    </div>;
}
