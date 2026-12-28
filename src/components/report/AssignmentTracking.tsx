"use client";

import { useEffect, useState } from "react";
import { awaitingReviewCount, percentSeries, type ClientAssignment } from "@/lib/assignmentView";
import ProgressChart from "./ProgressChart";

// Report section: per-assignment submissions, latest score and review status, plus percent over time.
export default function AssignmentTracking() {
  const [list, setList] = useState<ClientAssignment[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    fetch("/api/assignments")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("load failed"))))
      .then((d: { assignments: ClientAssignment[] }) => setList(d.assignments))
      .catch(() => setFailed(true));
  }, []);

  const all = (list ?? []).flatMap((a) => a.submissions);
  const awaiting = awaitingReviewCount(all);

  return (
    <section className="space-y-3" aria-label="Assignments tracking">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Assignments</h2>
        <p className="text-sm text-slate-300">Awaiting teacher review: <span className="font-mono">{awaiting}</span></p>
      </div>
      {failed && <p role="alert" className="text-sm text-amber-300">Could not load assignment results.</p>}
      {!failed && list === null && <p className="text-sm text-slate-400">Loading assignments…</p>}
      {list !== null && all.length === 0 && <p className="text-sm text-slate-400">Complete an assignment to see it tracked here.</p>}
      {list !== null && all.length > 0 && (
        <>
          <div className="overflow-x-auto rounded-xl ring-1 ring-white/10">
            <table className="w-full text-sm">
              <caption className="sr-only">Assignment submissions, latest score and review status</caption>
              <thead className="bg-white/5 text-left text-slate-400">
                <tr><th scope="col" className="px-3 py-2">Assignment</th><th scope="col" className="px-3 py-2">Submissions</th><th scope="col" className="px-3 py-2">Latest score</th><th scope="col" className="px-3 py-2">Status</th></tr>
              </thead>
              <tbody>
                {list.map((a) => {
                  const latest = a.submissions[a.submissions.length - 1];
                  return (
                    <tr key={a.id} className="border-t border-white/5">
                      <td className="px-3 py-2">{a.title}</td>
                      <td className="px-3 py-2 font-mono">{a.submissions.length}</td>
                      <td className="px-3 py-2 font-mono">{latest ? `${latest.percent}%` : "—"}</td>
                      <td className="px-3 py-2">{latest ? (latest.status === "reviewed" ? "Reviewed" : "Submitted") : "Not submitted"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <ProgressChart series={percentSeries(all)} />
        </>
      )}
    </section>
  );
}
