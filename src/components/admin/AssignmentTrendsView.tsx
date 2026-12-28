"use client";

import { useEffect, useState } from "react";
import { requestJson } from "@/lib/adminView";
import { MIN_TREND_SAMPLE, type TrendGroup, type TrendSummary } from "@/lib/assignmentTracking";
import { SKILL_LABEL, type SkillId } from "@/lib/skills";
import EmptyState from "./ui/EmptyState";
import LoadingState from "./ui/LoadingState";
import StatCard, { StatGrid } from "./ui/StatCard";
import { cellClass, dur, pct } from "./assignmentAdminShared";

const TEMPLATE_ROWS = 50;
const enough = (g: TrendGroup) => (g.enoughData ? null : `Not enough data (${g.completed} of ${MIN_TREND_SAMPLE} completed)`);

// Completion rate, average time and accuracy. Averages are hidden until a group has enough completed assignments.
export default function AssignmentTrendsView() {
  const [data, setData] = useState<TrendSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void requestJson<TrendSummary>("/api/admin/assignments/trends").then((res) => {
      if (!live) return;
      if (res.ok) setData(res.data);
      else setError(res.error);
    });
    return () => { live = false; };
  }, []);

  if (error) return <p role="alert" className="text-sm text-amber-300">{error}</p>;
  if (!data) return <LoadingState label="Loading trends…" />;

  const o = data.overall;
  const skillName = (key: string) => SKILL_LABEL[key as SkillId] ?? key;
  const shownTemplates = data.byTemplate.slice(0, TEMPLATE_ROWS);

  return (
    <div className="space-y-6">
      {!data.enoughData && <EmptyState title={data.message} hint="Averages appear once enough learners have completed assignments." />}
      {data.enoughData && <p className="text-sm text-slate-300">{data.message}</p>}

      <StatGrid>
        <StatCard label="Completion rate" value={pct(o.completionRate)} hint={`${o.completed} of ${o.assigned} assignments submitted`} />
        <StatCard label="Average completion time" value={o.enoughData ? dur(o.avgDurationSec) : "Not enough data"} hint="From first open to first submission" />
        <StatCard label="Average score" value={o.enoughData ? pct(o.avgPercent !== null ? o.avgPercent / 100 : null) : "Not enough data"} hint="First submission" />
      </StatGrid>

      <GroupTable title="By skill" groups={data.bySkill} name={skillName} empty="No assignments yet." />
      <GroupTable title={`By template${data.byTemplate.length > TEMPLATE_ROWS ? ` (top ${TEMPLATE_ROWS} of ${data.byTemplate.length})` : ""}`}
        groups={shownTemplates} name={(k) => k} mono empty="No template assignments yet." />
    </div>
  );
}

function GroupTable({ title, groups, name, empty, mono }: { title: string; groups: TrendGroup[]; name: (key: string) => string; empty: string; mono?: boolean }) {
  return (
    <section aria-label={title} className="space-y-2">
      <h4 className="text-sm font-semibold text-slate-200">{title}</h4>
      {groups.length === 0 ? <EmptyState title={empty} /> : (
        <div className="overflow-x-auto rounded-2xl bg-[#131a26] ring-1 ring-white/10">
          <table className="w-full text-left text-sm md:min-w-[640px]">
            <caption className="sr-only">{title}</caption>
            <thead className="sr-only md:not-sr-only md:table-header-group">
              <tr className="text-slate-400">
                <th scope="col" className="px-3 py-2">Name</th>
                <th scope="col" className="px-3 py-2">Assigned</th>
                <th scope="col" className="px-3 py-2">Completion rate</th>
                <th scope="col" className="px-3 py-2">Average time</th>
                <th scope="col" className="px-3 py-2">Average score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {groups.map((g) => {
                const note = enough(g);
                return (
                  <tr key={g.key} className="align-top">
                    <td data-label="Name" className={`${cellClass} ${mono ? "font-mono" : ""}`}>{name(g.key)}</td>
                    <td data-label="Assigned" className={cellClass}>{g.assigned}</td>
                    <td data-label="Completion rate" className={cellClass}>{pct(g.completionRate)}</td>
                    <td data-label="Average time" className={cellClass}>{note ?? dur(g.avgDurationSec)}</td>
                    <td data-label="Average score" className={cellClass}>{note ?? pct(g.avgPercent !== null ? g.avgPercent / 100 : null)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
