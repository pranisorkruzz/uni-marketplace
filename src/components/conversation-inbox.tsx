"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { SiteWordmark } from "@/components/site-wordmark";
import { readJson } from "@/lib/read-json";

type Conversation = {
  id: string;
  listing: { id: string; title: string; photos: string[] };
  otherParticipant: { id: string; name: string };
  latestMessage: { body: string; createdAt: string } | null;
};

export function ConversationInbox({
  activeConversationId,
  children,
  initialConversations,
}: {
  activeConversationId?: string;
  children?: ReactNode;
  initialConversations?: Conversation[];
}) {
  const hasInitial = initialConversations !== undefined;
  const [conversations, setConversations] = useState<Conversation[]>(initialConversations ?? []);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(!hasInitial);
  const [search, setSearch] = useState("");
  const [order, setOrder] = useState("recent");
  useEffect(() => {
    if (hasInitial) return;
    const controller = new AbortController();
    void fetch("/api/conversations", { signal: controller.signal }).then(async (response) => {
      const payload = await readJson<{ error?: string; conversations?: Conversation[] }>(response);
      if (!response.ok) throw new Error(payload?.error ?? "Conversations could not be loaded.");
      setConversations(payload?.conversations ?? []);
    }).catch((reason: unknown) => {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Conversations could not be loaded.");
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [hasInitial]);
  const visibleConversations = useMemo(() => conversations
    .filter((conversation) => `${conversation.listing.title} ${conversation.otherParticipant.name} ${conversation.latestMessage?.body ?? ""}`.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => {
      const first = a.latestMessage?.createdAt ?? "";
      const second = b.latestMessage?.createdAt ?? "";
      return order === "oldest" ? first.localeCompare(second) : second.localeCompare(first);
    }), [conversations, order, search]);
  return <main className="browse-page messages-page">
    <header className="browse-header"><SiteWordmark /><nav aria-label="Marketplace navigation"><Link href="/browse">Browse Listings</Link><Link href="/saved-listings">Saved</Link><Link href="/">Home</Link></nav></header>
    <section className={`inbox-workspace${activeConversationId ? " inbox-workspace--thread" : ""}`}>
      <aside className="inbox-sidebar" aria-label="Conversation list">
        <div className="inbox-sidebar-heading"><div><p className="section-kicker">YOUR MESSAGES</p><h1>Inbox <span>{conversations.length}</span></h1></div>
          <label className="inbox-sort"><span className="sr-only">Sort conversations</span><select value={order} onChange={(event) => setOrder(event.target.value)}><option value="recent">Recent</option><option value="oldest">Oldest</option></select></label>
        </div>
        <label className="inbox-search"><span className="sr-only">Search conversations</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search people, listings, messages" /></label>
        {loading && <p role="status" className="inbox-state">Loading conversations…</p>}
        {error && <p className="listing-form-error" role="alert">{error}</p>}
        {!loading && !error && conversations.length === 0 && <div className="inbox-state"><h2>No conversations yet</h2><p>Start a conversation from an active listing.</p><Link className="button button-small" href="/browse">Browse listings</Link></div>}
        {!loading && !error && conversations.length > 0 && visibleConversations.length === 0 && <p className="inbox-state">No conversations match that search.</p>}
        <div className="conversation-list">{visibleConversations.map((conversation) => <Link aria-current={conversation.id === activeConversationId ? "page" : undefined} className={`conversation-card${conversation.id === activeConversationId ? " is-active" : ""}`} href={`/messages/${encodeURIComponent(conversation.id)}`} key={conversation.id}>
          {conversation.listing.photos[0] ? <Image src={conversation.listing.photos[0]} alt="" width={56} height={52} /> : <div className="conversation-thumbnail" aria-hidden="true">CM</div>}
          <span className="conversation-card-copy"><span className="conversation-card-top"><strong>{conversation.otherParticipant.name}</strong><time>{conversation.latestMessage ? new Date(conversation.latestMessage.createdAt).toLocaleDateString("en", { month: "short", day: "numeric" }) : ""}</time></span><strong className="conversation-listing-title">{conversation.listing.title}</strong><span>{conversation.latestMessage?.body ?? "No messages yet"}</span></span>
        </Link>)}</div>
      </aside>
      <section className="inbox-detail" aria-label={activeConversationId ? "Selected conversation" : "Conversation preview"}>
        {children ?? <div className="inbox-prompt"><p className="section-kicker">{conversations.length ? "YOUR MESSAGES" : "MARKETPLACE MESSAGES"}</p><h2>{conversations.length ? "Choose a conversation" : "Keep your conversations in one place."}</h2><p>{conversations.length ? "Select a conversation to read the messages and reply." : "When you contact a seller, your conversation will show up here."}</p>{!conversations.length && <Link className="button button-small" href="/browse">Browse listings</Link>}</div>}
      </section>
    </section>
  </main>;
}
