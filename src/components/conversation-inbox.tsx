"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { SiteWordmark } from "@/components/site-wordmark";
import { readJson } from "@/lib/read-json";

type Conversation = {
  id: string;
  listing: { id: string; title: string; photos: string[] };
  otherParticipant: { id: string; name: string };
  latestMessage: { body: string; createdAt: string } | null;
};

export function ConversationInbox() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/conversations", { signal: controller.signal }).then(async (response) => {
      const payload = await readJson<{ error?: string; conversations?: Conversation[] }>(response);
      if (!response.ok) throw new Error(payload?.error ?? "Conversations could not be loaded.");
      setConversations(payload?.conversations ?? []);
    }).catch((reason: unknown) => {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Conversations could not be loaded.");
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);
  return <main className="browse-page messages-page">
    <header className="browse-header"><SiteWordmark /><nav aria-label="Marketplace navigation"><Link href="/browse">Browse Listings</Link><Link href="/">Home</Link></nav></header>
    <section className="browse-content conversation-inbox">
      <p className="section-kicker">Your messages</p><h1>Conversations</h1>
      {loading && <p role="status">Loading Conversations…</p>}
      {error && <p className="listing-form-error" role="alert">{error}</p>}
      {!loading && !error && conversations.length === 0 && <div className="listing-empty"><h2>No Conversations yet</h2><p>Start a Conversation from any active Listing.</p><Link className="button" href="/browse">Browse Listings</Link></div>}
      <div className="conversation-list">{conversations.map((conversation) => <Link className="conversation-card" href={`/messages/${encodeURIComponent(conversation.id)}`} key={conversation.id}>
        {conversation.listing.photos[0] ? <Image src={conversation.listing.photos[0]} alt="" width={112} height={92} /> : <div className="conversation-thumbnail">CM</div>}
        <span className="conversation-card-copy"><strong>{conversation.listing.title}</strong><span>With {conversation.otherParticipant.name}</span><span>{conversation.latestMessage?.body ?? "No messages yet"}</span></span>
      </Link>)}</div>
    </section>
  </main>;
}
