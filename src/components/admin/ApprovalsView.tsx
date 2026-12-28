"use client";

import { useCallback, useEffect, useState } from "react";
import { STUDY_LEVEL_LABEL } from "@/lib/profileForm";
import { requestJson, when, type AdminUser } from "@/lib/adminView";
import PageHeader from "./ui/PageHeader";
import StatCard, { StatGrid } from "./ui/StatCard";
import StatusBadge from "./ui/StatusBadge";
import EmptyState from "./ui/EmptyState";
import LoadingState from "./ui/LoadingState";
import Toast from "./ui/Toast";

// Pending sign-ups only. Reject asks for confirmation in place before it is sent.
export default function ApprovalsView() {
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await requestJson<{ users: AdminUser[] }>("/api/admin/users");
    if (r.ok) { setUsers(r.data.users); setError(null); } else setError(r.error);
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function decide(u: AdminUser, status: "approved" | "rejected") {
    setBusy(u.id);
    setError(null);
    const r = await requestJson(`/api/admin/users/${u.id}`, { method: "PATCH", body: JSON.stringify({ status }) });
    setBusy(null);
    setConfirming(null);
    if (!r.ok) { setToast({ tone: "error", text: r.error }); return; }
    setToast({ tone: "ok", text: `${u.name} was ${status}.` });
    await load();
  }

  if (error && !users) return <p role="alert" className="rounded-xl bg-rose-500/10 p-4 text-sm text-rose-200 ring-1 ring-rose-400/30">{error}</p>;
  if (!users) return <LoadingState label="Loading sign-ups…" />;
  const pending = users.filter((u) => u.status === "pending");
  const count = (s: AdminUser["status"]) => users.filter((u) => u.status === s).length;

  return (
    <div className="space-y-6">
      <PageHeader title="Sign-ups waiting for approval" description="Review each new account. Approved people can sign in straight away." />
      <StatGrid>
        <StatCard label="Waiting" value={pending.length} hint="Need a decision" />
        <StatCard label="Approved" value={count("approved")} />
        <StatCard label="Rejected" value={count("rejected")} />
        <StatCard label="All accounts" value={users.length} />
      </StatGrid>
      {error && <p role="alert" className="rounded-xl bg-rose-500/10 p-4 text-sm text-rose-200 ring-1 ring-rose-400/30">{error}</p>}
      {pending.length === 0 ? (
        <EmptyState title="No sign-ups are waiting for approval." hint="New sign-ups appear here for a decision." />
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {pending.map((u) => (
            <li key={u.id} className="space-y-4 rounded-xl bg-[#131a26] p-5 ring-1 ring-white/10">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-slate-100">{u.name}</p>
                  <p className="truncate text-sm text-slate-400">{u.email}</p>
                </div>
                <StatusBadge tone="pending">Pending</StatusBadge>
              </div>
              <dl className="grid gap-2 text-sm sm:grid-cols-[120px_1fr]">
                <dt className="text-slate-400">Signed up</dt><dd className="text-slate-100">{when(u.createdAt)}</dd>
                <dt className="text-slate-400">Study level</dt><dd className="text-slate-100">{(STUDY_LEVEL_LABEL as Record<string, string>)[u.profile.studyLevel] ?? u.profile.studyLevel}</dd>
                <dt className="text-slate-400">Goal</dt><dd className="text-slate-100">{u.profile.goal || "Not given"}</dd>
              </dl>
              {confirming === u.id ? (
                <div className="flex flex-wrap items-center gap-3 rounded-lg bg-amber-500/10 p-3 ring-1 ring-amber-400/30">
                  <p className="flex-1 text-sm text-amber-100">Reject {u.name}? They will not be able to sign in.</p>
                  <button type="button" className="btn min-h-10 px-4" onClick={() => void decide(u, "rejected")} disabled={busy === u.id}>Yes, reject</button>
                  <button type="button" className="btn min-h-10 px-4" onClick={() => setConfirming(null)}>Cancel</button>
                </div>
              ) : (
                <div className="flex flex-wrap gap-3">
                  <button type="button" className="btn btn-primary min-h-10 px-4" onClick={() => void decide(u, "approved")} disabled={busy === u.id}>Approve {u.name}</button>
                  <button type="button" className="btn min-h-10 px-4" onClick={() => setConfirming(u.id)} disabled={busy === u.id}>Reject {u.name}</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <Toast message={toast?.text ?? null} tone={toast?.tone ?? "ok"} onDismiss={() => setToast(null)} />
    </div>
  );
}
