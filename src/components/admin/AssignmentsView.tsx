"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { requestJson, type AdminUser } from "@/lib/adminView";
import { DEFAULT_SCHEDULE, nextPeriodStart, type Schedule } from "@/lib/assignmentSchedule";
import PageHeader from "./ui/PageHeader";
import EmptyState from "./ui/EmptyState";
import LoadingState from "./ui/LoadingState";
import Toast from "./ui/Toast";
import SegmentedControl from "./ui/SegmentedControl";
import AssignmentTemplatesView from "./AssignmentTemplatesView";
import AssignmentTrendsView from "./AssignmentTrendsView";
import { STATUS_TEXT, cellClass, dur, fieldClass, loadAllAssignmentRows, loadLearners, type AdminAssignmentRow } from "./assignmentAdminShared";
import SubmitButton from "@/components/ui/SubmitButton";
import Collapsible from "@/components/ui/Collapsible";

type Section = "templates" | "assign" | "status" | "trends";
const SECTIONS = [
  { value: "templates" as const, label: "Templates" },
  { value: "assign" as const, label: "Create and assign" },
  { value: "status" as const, label: "Learner status" },
  { value: "trends" as const, label: "Trends" },
];
const SCHEDULES: Record<"weekly" | "monthly", { label: string; schedule: Schedule }> = {
  weekly: { label: "Weekly, on Thursday", schedule: DEFAULT_SCHEDULE },
  monthly: { label: "Second Thursday of the month", schedule: { mode: "monthly", weekday: 4, week: 2 } },
};

// The Assignments tab of the admin console. Admin-only; every call goes through the admin routes.
export default function AssignmentsView() {
  const [section, setSection] = useState<Section>("assign");
  return (
    <section aria-label="Assignments management" className="space-y-6">
      <PageHeader title="Assignments" description="Templates, assigning work to learners, their progress and trends. Learners receive assignments here; they cannot create them." />
      <SegmentedControl label="Assignment sections" options={SECTIONS} value={section} onChange={setSection} />
      {section === "templates" && <AssignmentTemplatesView />}
      {section === "assign" && <AssignSection />}
      {section === "status" && <LearnerStatusSection />}
      {section === "trends" && <AssignmentTrendsView />}
    </section>
  );
}

// Create and assign: pick a learner, a template (or let the system pick), and a schedule. A second open assignment needs replace.
function AssignSection() {
  const [learners, setLearners] = useState<AdminUser[] | null>(null);
  const [learnerId, setLearnerId] = useState("");
  const [source, setSource] = useState<"auto" | "template">("auto");
  const [templateId, setTemplateId] = useState("");
  const [cycle, setCycle] = useState<"weekly" | "monthly">("weekly");
  const [busy, setBusy] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [conflict, setConflict] = useState(false);
  const [toast, setToast] = useState<{ tone: "ok" | "error"; message: string } | null>(null);
  const [lastDue, setLastDue] = useState<string | null>(null);

  useEffect(() => {
    void loadLearners().then((res) => {
      if (res.ok) setLearners(res.data);
      else setToast({ tone: "error", message: res.error });
    });
  }, []);

  const nextDue = useMemo(() => nextPeriodStart(new Date(), SCHEDULES[cycle].schedule), [cycle]);

  const assign = async (replace: boolean) => {
    setBusy(true);
    setFieldErrors({});
    const body = { learnerId, templateId: source === "template" ? templateId.trim() : null, replace, schedule: SCHEDULES[cycle].schedule };
    const res = await requestJson<{ assignment: AdminAssignmentRow; nextDue: string }>("/api/admin/assignments/assign", { method: "POST", body: JSON.stringify(body) });
    setBusy(false);
    if (res.ok) {
      setConflict(false);
      setLastDue(res.data.nextDue);
      const name = learners?.find((l) => l.id === learnerId)?.name ?? "the learner";
      setToast({ tone: "ok", message: `Assigned "${res.data.assignment.title}" to ${name}. Next due ${res.data.nextDue}.` });
      return;
    }
    if (res.status === 409) {
      setConflict(true);
      setToast({ tone: "error", message: res.error });
      return;
    }
    setFieldErrors(res.fields ?? {});
    setToast({ tone: "error", message: res.error });
  };

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!learnerId) { setFieldErrors({ learnerId: "Choose a learner." }); return; }
    if (source === "template" && !templateId.trim()) { setFieldErrors({ templateId: "Enter a template id, or choose the automatic pick." }); return; }
    setConflict(false);
    void assign(false);
  };

  return (
    <div className="space-y-6">
      <Collapsible summary={<span className="text-sm font-semibold text-slate-200">New assignment</span>}>
<form onSubmit={onSubmit} aria-label="Create and assign" className="space-y-5">
        <div className="space-y-1">
          <label htmlFor="assign-learner" className="block text-sm font-medium">Learner</label>
          {learners === null ? <LoadingState label="Loading learners…" /> : learners.length === 0 ? (
            <EmptyState title="No learners yet" hint="Learners appear here once their sign-up is approved." />
          ) : (
            <select id="assign-learner" className={fieldClass} value={learnerId} aria-invalid={!!fieldErrors.learnerId} aria-describedby={fieldErrors.learnerId ? "assign-learner-err" : undefined}
              onChange={(e) => setLearnerId(e.target.value)}>
              <option value="">Choose a learner</option>
              {learners.map((l) => <option key={l.id} value={l.id}>{l.name} · {l.email}</option>)}
            </select>
          )}
          {fieldErrors.learnerId && <p id="assign-learner-err" role="alert" className="text-sm text-amber-300">{fieldErrors.learnerId}</p>}
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Work to assign</legend>
          <label className="flex min-h-10 items-center gap-2 text-sm"><input type="radio" name="source" checked={source === "auto"} onChange={() => setSource("auto")} className="size-4" />System picks from the learner&apos;s level, skills and tier</label>
          <label className="flex min-h-10 items-center gap-2 text-sm"><input type="radio" name="source" checked={source === "template"} onChange={() => setSource("template")} className="size-4" />A specific template</label>
          {source === "template" && (
            <div className="space-y-1 pl-6">
              <label htmlFor="assign-template" className="block text-sm">Template id</label>
              <input id="assign-template" className={`${fieldClass} font-mono`} value={templateId} placeholder="s2-eleven-add-easy-07" maxLength={64}
                aria-invalid={!!fieldErrors.templateId} aria-describedby={fieldErrors.templateId ? "assign-template-err" : "assign-template-hint"}
                onChange={(e) => setTemplateId(e.target.value)} />
              <p id="assign-template-hint" className="text-xs text-slate-400">Copy the id from the Templates section.</p>
              {fieldErrors.templateId && <p id="assign-template-err" role="alert" className="text-sm text-amber-300">{fieldErrors.templateId}</p>}
            </div>
          )}
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor="assign-cycle" className="block text-sm font-medium">Schedule</label>
            <select id="assign-cycle" className={fieldClass} value={cycle} onChange={(e) => setCycle(e.target.value as "weekly" | "monthly")}>
              {Object.entries(SCHEDULES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </div>
          <p className="self-end text-sm text-slate-300" aria-live="polite">Next due: <span className="font-mono">{nextDue}</span></p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <SubmitButton busy={busy} label="Assign" busyLabel="Assigning…" disabled={!learners || learners.length === 0} className="min-h-10" />
          {conflict && (
            <button type="button" className="btn min-h-10" disabled={busy} onClick={() => void assign(true)}>Replace the open assignment</button>
          )}
        </div>
        {conflict && <p className="text-sm text-amber-300">Replacing removes the open assignment that has no submissions yet. Submitted work is never removed.</p>}
        {lastDue && <p className="text-xs text-slate-400">The last assignment rotates on {lastDue}.</p>}
      </form>
</Collapsible>
      <Toast message={toast?.message ?? null} tone={toast?.tone ?? "ok"} onDismiss={() => setToast(null)} />
    </div>
  );
}

// Learner status: each learner's open, submitted and reviewed assignments, and completion time.
function LearnerStatusSection() {
  const [learners, setLearners] = useState<AdminUser[] | null>(null);
  const [rows, setRows] = useState<AdminAssignmentRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    setError(null);
    const [l, r] = await Promise.all([loadLearners(), loadAllAssignmentRows()]);
    if (!l.ok) return setError(l.error);
    if (!r.ok) return setError(r.error);
    setLearners(l.data);
    setRows(r.data);
  }, []);

  useEffect(() => { void load(); }, [load]);

  if (error) return <p role="alert" className="text-sm text-amber-300">{error}</p>;
  if (learners === null || rows === null) return <LoadingState label="Loading learner status…" />;

  const q = search.trim().toLowerCase();
  const visible = learners.filter((l) => !q || l.name.toLowerCase().includes(q) || l.email.toLowerCase().includes(q));

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <label htmlFor="status-search" className="block text-sm font-medium">Find a learner</label>
        <input id="status-search" type="search" className={`${fieldClass} sm:max-w-sm`} value={search} placeholder="Name or email" onChange={(e) => setSearch(e.target.value)} />
      </div>
      {visible.length === 0 ? <EmptyState title="No learners match" hint="Try a different name or email." /> : (
        <div className="card p-5 overflow-x-auto">
          <table className="w-full text-left text-sm md:min-w-[720px]">
            <caption className="sr-only">Assignment status for each learner</caption>
            <thead className="sr-only md:not-sr-only md:table-header-group">
              <tr className="text-slate-400">
                <th scope="col" className="px-3 py-2">Learner</th>
                <th scope="col" className="px-3 py-2">Open</th>
                <th scope="col" className="px-3 py-2">Submitted</th>
                <th scope="col" className="px-3 py-2">Reviewed</th>
                <th scope="col" className="px-3 py-2">Completion time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {visible.map((l) => {
                const mine = rows.filter((r) => r.learnerId === l.id);
                const open = mine.filter((r) => r.status === "open");
                const submitted = mine.filter((r) => r.status === "submitted");
                const reviewed = mine.filter((r) => r.status === "reviewed");
                const times = mine.map((r) => r.durationSec).filter((d): d is number => d !== null);
                const avg = times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : null;
                return (
                  <tr key={l.id} className="align-top">
                    <td data-label="Learner" className={`${cellClass} font-medium`}>{l.name}<span className="block text-xs font-normal text-slate-400">{l.email}</span></td>
                    <td data-label="Open" className={cellClass}>{open.length === 0 ? "None" : <>{STATUS_TEXT.open}: {open[0].title}{open.length > 1 ? ` (+${open.length - 1} more)` : ""}</>}</td>
                    <td data-label="Submitted" className={cellClass}>{submitted.length === 0 ? "None" : `${STATUS_TEXT.submitted}: ${submitted.length}`}</td>
                    <td data-label="Reviewed" className={cellClass}>{reviewed.length === 0 ? "None" : `${STATUS_TEXT.reviewed}: ${reviewed.length}`}</td>
                    <td data-label="Completion time" className={cellClass}>{mine.length === 0 ? "No assignments" : avg === null ? "Not recorded" : `Average ${dur(avg)}`}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
