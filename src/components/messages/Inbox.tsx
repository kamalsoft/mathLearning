"use client";

import { useEffect, useState } from "react";
import { requestJson, unreadCount, when } from "@/lib/adminView";

interface InboxMessage { id: string; title: string; body: string; createdAt: string; read: boolean }

// Learner inbox, newest first. Opening a message marks it read on the server.
export default function Inbox() {
  const [messages, setMessages] = useState<InboxMessage[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    void requestJson<{ messages: InboxMessage[] }>("/api/messages").then((r) => {
      if (r.ok) setMessages(r.data.messages); else setError(r.error);
    });
  }, []);

  async function toggle(m: InboxMessage) {
    const next = open === m.id ? null : m.id;
    setOpen(next);
    if (next && !m.read) {
      const r = await requestJson(`/api/messages/${m.id}/read`, { method: "POST" });
      if (r.ok) setMessages((list) => list?.map((x) => (x.id === m.id ? { ...x, read: true } : x)) ?? null);
    }
  }

  return (
    <section aria-labelledby="inbox-title" className="space-y-3 rounded-xl bg-[#131a26] p-4 ring-1 ring-white/10">
      <h3 id="inbox-title" className="text-sm font-semibold text-slate-200">Messages</h3>
      <p aria-live="polite" className="text-xs text-slate-400">
        {messages ? `${unreadCount(messages)} unread` : ""}
      </p>
      {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
      {messages && messages.length === 0 && <p className="text-sm text-slate-400">No messages yet.</p>}
      {messages && messages.length > 0 && (
        <ul className="space-y-2">
          {messages.map((m) => {
            const expanded = open === m.id;
            return (
              <li key={m.id} className="rounded-lg bg-[#0b0f17] p-3 ring-1 ring-white/5">
                <button type="button" aria-expanded={expanded} onClick={() => void toggle(m)}
                  className="flex min-h-10 w-full flex-wrap items-center gap-2 text-left text-sm text-slate-100">
                  {!m.read && <span className="rounded bg-sky-500/20 px-2 py-0.5 text-xs text-sky-200">New</span>}
                  <span className="font-medium">{m.title}</span>
                  <span className="ml-auto text-xs text-slate-400">{when(m.createdAt)}</span>
                </button>
                {expanded && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-300">{m.body}</p>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
