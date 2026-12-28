"use client";

import { useCallback, useEffect, useState } from "react";
import { STUDY_LEVEL_LABEL } from "@/lib/profileForm";
import { requestJson, when, type AdminUser } from "@/lib/adminView";

// Pending sign-ups only. Reject asks for confirmation in place before it is sent.
export default function ApprovalsView() {
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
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
    if (!r.ok) { setError(r.error); return; }
    setNotice(`${u.name} was ${status}.`);
    await load();
  }

  if (error && !users) return <p role="alert" className="text-rose-300">{error}</p>;
  if (!users) return <p className="text-slate-400" aria-live="polite">Loading sign-ups…</p>;
  const pending = users.filter((u) => u.status === "pending");

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold">Sign-ups waiting for approval</h3>
      {error && <p role="alert" className="rounded-lg bg-rose-500/10 p-3 text-sm text-rose-200 ring-1 ring-rose-400/30">{error}</p>}
      <p aria-live="polite" className="text-sm text-emerald-300">{notice}</p>
      {pending.length === 0 ? (
        <p className="text-slate-400">No sign-ups are waiting for approval.</p>
      ) : (
        <ul className="space-y-3">
          {pending.map((u) => (
            <li key={u.id} className="space-y-3 rounded-xl bg-[#131a26] p-4 ring-1 ring-white/10">
              <dl className="grid gap-1 text-sm sm:grid-cols-[120px_1fr]">
                <dt className="text-slate-400">Name</dt><dd className="text-slate-100">{u.name}</dd>
                <dt className="text-slate-400">Email</dt><dd className="text-slate-100">{u.email}</dd>
                <dt className="text-slate-400">Signed up</dt><dd className="text-slate-100">{when(u.createdAt)}</dd>
                <dt className="text-slate-400">Study level</dt><dd className="text-slate-100">{(STUDY_LEVEL_LABEL as Record<string, string>)[u.profile.studyLevel] ?? u.profile.studyLevel}</dd>
                <dt className="text-slate-400">Goal</dt><dd className="text-slate-100">{u.profile.goal || "Not given"}</dd>
              </dl>
              {confirming === u.id ? (
                <div className="flex flex-wrap items-center gap-3">
                  <p className="text-sm text-amber-200">Reject {u.name}? They will not be able to sign in.</p>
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
    </div>
  );
}
