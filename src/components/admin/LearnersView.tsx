"use client";

import { useCallback, useEffect, useState } from "react";
import { requestJson, when, type AdminUser } from "@/lib/adminView";
import LearnerReport from "./LearnerReport";

// All learners, one row each. Pick a row to open that learner's report below the table.
export default function LearnersView() {
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await requestJson<{ users: AdminUser[] }>("/api/admin/users");
    if (r.ok) { setUsers(r.data.users); setError(null); } else setError(r.error);
  }, []);

  useEffect(() => { void load(); }, [load]);

  if (error) return <p role="alert" className="text-rose-300">{error}</p>;
  if (!users) return <p className="text-slate-400" aria-live="polite">Loading learners…</p>;
  const learners = users.filter((u) => u.role === "learner");
  if (learners.length === 0) return <p className="text-slate-400">No learners have signed up yet.</p>;

  return (
    <div className="space-y-6">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <caption className="sr-only">Learners and their progress</caption>
          <thead className="text-slate-400">
            <tr>
              <th scope="col" className="p-2">Name</th>
              <th scope="col" className="p-2">Email</th>
              <th scope="col" className="p-2">Status</th>
              <th scope="col" className="p-2">Group</th>
              <th scope="col" className="p-2">Last sign-in</th>
              <th scope="col" className="p-2">Skills mastered</th>
              <th scope="col" className="p-2">Drills</th>
              <th scope="col" className="p-2">Quiz attempts</th>
              <th scope="col" className="p-2"><span className="sr-only">Report</span></th>
            </tr>
          </thead>
          <tbody>
            {learners.map((u) => (
              <tr key={u.id} className="border-t border-white/10 text-slate-200">
                <td className="p-2">{u.name}{u.isDemo && <span className="ml-2 rounded bg-amber-500/20 px-2 py-0.5 text-xs text-amber-200">Demo</span>}</td>
                <td className="p-2">{u.email}</td>
                <td className="p-2 capitalize">{u.status}</td>
                <td className="p-2">{u.group ?? "None"}</td>
                <td className="p-2">{when(u.lastSignInAt)}</td>
                <td className="p-2">{u.summary.skillsMastered}</td>
                <td className="p-2">{u.summary.drills}</td>
                <td className="p-2">{u.summary.quizAttempts}</td>
                <td className="p-2">
                  <button type="button" className="btn min-h-10 px-3" aria-pressed={selected === u.id}
                    onClick={() => setSelected(u.id)}>
                    {selected === u.id ? "Viewing" : "View report"}<span className="sr-only"> for {u.name}</span>
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {selected && <LearnerReport key={selected} userId={selected} onGroupSaved={() => void load()} />}
    </div>
  );
}
