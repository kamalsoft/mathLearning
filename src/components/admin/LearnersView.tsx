"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { requestJson, when, type AdminUser } from "@/lib/adminView";
import LearnerReport from "./LearnerReport";
import PageHeader from "./ui/PageHeader";
import StatCard, { StatGrid } from "./ui/StatCard";
import StatusBadge from "./ui/StatusBadge";
import EmptyState from "./ui/EmptyState";
import LoadingState from "./ui/LoadingState";
import SegmentedControl from "./ui/SegmentedControl";
import Toast from "./ui/Toast";

type Segment = "registered" | "demo";
type Action = "signout" | "disable" | "enable";
type Joined = "any" | "7" | "30" | "older";
type Status = "all" | AdminUser["status"];

// One demo-visitor lead, as returned by GET /api/admin/leads.
interface Lead {
  id: string; name: string; email: string; phone: string | null; willingness: string; marketingConsent: boolean; createdAt: string;
}
interface LeadsPage { total: number; matched: number; page: number; pageSize: number; leads: Lead[] }
type Selected = { kind: Segment; id: string } | null;

const PAGE_SIZE = 50;
const WILLINGNESS: Record<string, string> = { now: "Ready now", one_month: "Within a month", three_months: "Within three months", exploring: "Just exploring" };
const STATUS: Record<AdminUser["status"], { label: string; tone: "approved" | "rejected" | "pending" | "demo" }> = {
  approved: { label: "Active", tone: "approved" },
  disabled: { label: "Disabled", tone: "rejected" },
  rejected: { label: "Rejected", tone: "rejected" },
  pending: { label: "Pending", tone: "pending" },
  paused: { label: "Paused", tone: "pending" },
};
const JOINED: { value: Joined; label: string }[] = [
  { value: "any", label: "Any date" }, { value: "7", label: "Last 7 days" }, { value: "30", label: "Last 30 days" }, { value: "older", label: "Older than 30 days" },
];
const STATUS_CHIPS: { value: Status; label: string }[] = [
  { value: "all", label: "All" }, { value: "approved", label: "Active" }, { value: "paused", label: "Paused" }, { value: "disabled", label: "Disabled" }, { value: "pending", label: "Pending" },
];

// Table cells carry data-label so each row reads as a stacked card below md.
const cell = "block px-2 py-2 md:table-cell md:px-3 md:py-2 before:block before:text-xs before:text-slate-400 before:content-[attr(data-label)] md:before:content-none";
const chip = (on: boolean) => `min-h-9 rounded-full px-3 text-xs font-medium ring-1 ${on ? "bg-sky-500/20 text-sky-100 ring-sky-400/40" : "text-slate-300 ring-white/15 hover:bg-white/5"}`;

function joinedOk(createdAt: string, joined: Joined): boolean {
  if (joined === "any") return true;
  const age = Date.now() - Date.parse(createdAt);
  const day = 86_400_000;
  if (joined === "7") return age <= 7 * day;
  if (joined === "30") return age <= 30 * day;
  return age > 30 * day;
}

// Two selections: registered learners (accounts, with actions) and demo visitors (leads, read only).
export default function LearnersView() {
  const [segment, setSegment] = useState<Segment>("registered");
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [leads, setLeads] = useState<LeadsPage | null>(null);
  const [leadItems, setLeadItems] = useState<Lead[]>([]);
  const [leadPage, setLeadPage] = useState(1);
  const [leadsError, setLeadsError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<Status>("all");
  const [willingness, setWillingness] = useState<string>("all");
  const [joined, setJoined] = useState<Joined>("any");
  const [selected, setSelected] = useState<Selected>(null);
  const [showReport, setShowReport] = useState(false);
  const [confirming, setConfirming] = useState<{ id: string; action: Action } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ message: string; tone: "ok" | "error" } | null>(null);

  const load = useCallback(async () => {
    const r = await requestJson<{ users: AdminUser[] }>("/api/admin/users");
    if (r.ok) { setUsers(r.data.users); setError(null); } else setError(r.error);
  }, []);
  useEffect(() => { void load(); }, [load]);

  // Leads are fetched per page; search and willingness go to the server, joined date filters the loaded rows.
  useEffect(() => {
    if (segment !== "demo") return;
    let cancelled = false;
    const t = setTimeout(async () => {
      const qs = new URLSearchParams({ segment: "demo", page: String(leadPage), pageSize: String(PAGE_SIZE) });
      if (search.trim()) qs.set("search", search.trim());
      if (willingness !== "all") qs.set("willingness", willingness);
      const r = await requestJson<LeadsPage>(`/api/admin/leads?${qs}`);
      if (cancelled) return;
      if (!r.ok) { setLeadsError(r.error); return; }
      setLeadsError(null);
      setLeads(r.data);
      setLeadItems((prev) => (leadPage === 1 ? r.data.leads : [...prev, ...r.data.leads]));
    }, 200);
    return () => { cancelled = true; clearTimeout(t); };
  }, [segment, search, willingness, leadPage]);

  // Changing a server-side filter starts again from page one.
  useEffect(() => { setLeadPage(1); }, [search, willingness]);

  const learners = useMemo(() => (users ?? []).filter((u) => u.role === "learner" && !u.isDemo), [users]);
  const demoAccounts = useMemo(() => (users ?? []).filter((u) => u.role === "learner" && u.isDemo).length, [users]);
  const shownLearners = learners.filter((u) =>
    (status === "all" || u.status === status) && joinedOk(u.createdAt, joined) &&
    (search.trim() === "" || `${u.name} ${u.email}`.toLowerCase().includes(search.trim().toLowerCase())));
  const shownLeads = leadItems.filter((l) => joinedOk(l.createdAt, joined));
  const sum = (pick: (u: AdminUser) => number) => learners.reduce((n, u) => n + pick(u), 0);
  const filtersOn = search !== "" || status !== "all" || willingness !== "all" || joined !== "any";

  function clearFilters() { setSearch(""); setStatus("all"); setWillingness("all"); setJoined("any"); }
  function pick(kind: Segment, id: string) { setSelected({ kind, id }); setShowReport(false); setConfirming(null); }
  // Closing returns focus to the row that opened the panel, so keyboard users keep their place.
  const rowButtons = useRef(new Map<string, HTMLButtonElement>());
  const panelRef = useRef<HTMLElement | null>(null);
  const closePanel = useCallback(() => {
    if (selected) rowButtons.current.get(`${selected.kind}:${selected.id}`)?.focus();
    setSelected(null); setShowReport(false); setConfirming(null);
  }, [selected]);
  useEffect(() => {
    if (!selected) return;
    panelRef.current?.focus();
    const onKey = (e: globalThis.KeyboardEvent) => { if (e.key === "Escape") closePanel(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [selected, closePanel]);
  const rowRef = (kind: Segment, id: string) => (el: HTMLButtonElement | null) => {
    if (el) rowButtons.current.set(`${kind}:${id}`, el); else rowButtons.current.delete(`${kind}:${id}`);
  };

  async function run(u: AdminUser, action: Action) {
    setBusy(u.id);
    setConfirming(null);
    const r = action === "signout"
      ? await requestJson<unknown>(`/api/admin/users/${u.id}/sessions`, { method: "POST" })
      : await requestJson<unknown>(`/api/admin/users/${u.id}`, { method: "PATCH", body: JSON.stringify({ status: action === "disable" ? "disabled" : "approved" }) });
    setBusy(null);
    if (!r.ok) { setNotice({ message: `${u.name}: ${r.error}`, tone: "error" }); return; }
    const done = action === "signout" ? "signed out everywhere" : action === "disable" ? "disabled" : "enabled";
    setNotice({ message: `${u.name} ${done}.`, tone: "ok" });
    await load();
  }

  const confirmLabel = (u: AdminUser, a: Action) => (a === "signout" ? `Sign out ${u.name} everywhere` : `Disable ${u.name}`);
  const selectedUser = selected?.kind === "registered" ? learners.find((u) => u.id === selected.id) ?? null : null;
  const selectedLead = selected?.kind === "demo" ? leadItems.find((l) => l.id === selected.id) ?? null : null;

  if (error) return <p role="alert" className="rounded-xl bg-rose-500/10 p-4 text-sm text-rose-200 ring-1 ring-rose-400/30">{error}</p>;
  if (!users) return <LoadingState label="Loading learners…" />;

  const segmentOptions = [
    { value: "registered" as const, label: "Registered learners", count: learners.length },
    { value: "demo" as const, label: "Demo visitors", count: leads?.total ?? 0 },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Learners" description="Registered learners and demo visitors. Open a row for details." />
      <StatGrid>
        <StatCard label="Registered learners" value={learners.length} />
        <StatCard label="Demo visitors" value={leads?.total ?? 0} hint={`${demoAccounts} demo accounts active`} />
        <StatCard label="Skills mastered" value={sum((u) => u.summary.skillsMastered)} hint="Across registered learners" />
        <StatCard label="Quiz attempts" value={sum((u) => u.summary.quizAttempts)} hint={`${sum((u) => u.summary.drills)} drills in total`} />
      </StatGrid>

      <Toast message={notice?.message ?? null} tone={notice?.tone ?? "ok"} onDismiss={() => setNotice(null)} />

      <div className="flex flex-wrap items-center gap-3">
        <SegmentedControl label="Show" options={segmentOptions} value={segment} onChange={(v) => { setSegment(v); setSelected(null); setShowReport(false); setConfirming(null); }} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor="learners-search">Search {segment === "demo" ? "demo visitors" : "learners"}</label>
        <input id="learners-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)}
          placeholder={segment === "demo" ? "Search name or email" : "Search name or email"}
          className="min-h-10 w-full rounded-lg bg-white/5 px-3 text-sm text-slate-100 ring-1 ring-white/15 placeholder:text-slate-500 sm:w-72" />
        {segment === "registered" && (
          <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-1.5">
            {STATUS_CHIPS.map((s) => (
              <button key={s.value} type="button" aria-pressed={status === s.value} className={chip(status === s.value)} onClick={() => setStatus(s.value)}>{s.label}</button>
            ))}
          </div>
        )}
        {segment === "demo" && (
          <div role="group" aria-label="Filter by willingness" className="flex flex-wrap gap-1.5">
            {[{ value: "all", label: "Any time" }, ...Object.entries(WILLINGNESS).map(([value, label]) => ({ value, label }))].map((w) => (
              <button key={w.value} type="button" aria-pressed={willingness === w.value} className={chip(willingness === w.value)} onClick={() => setWillingness(w.value)}>{w.label}</button>
            ))}
          </div>
        )}
        <div role="group" aria-label="Filter by joined date" className="flex flex-wrap gap-1.5">
          {JOINED.map((j) => (
            <button key={j.value} type="button" aria-pressed={joined === j.value} className={chip(joined === j.value)} onClick={() => setJoined(j.value)}>{j.label}</button>
          ))}
        </div>
        {filtersOn && <button type="button" className="btn min-h-9 px-3 text-xs" onClick={clearFilters}>Clear filters</button>}
      </div>

      {segment === "registered" ? (
        learners.length === 0 ? (
          <EmptyState title="No registered learners yet." hint="Approved sign-ups appear here." />
        ) : shownLearners.length === 0 ? (
          <EmptyState title="No learners match these filters." hint={<button type="button" className="underline" onClick={clearFilters}>Clear filters</button>} />
        ) : (
          <div className="max-h-[70vh] overflow-auto rounded-xl ring-1 ring-white/10">
            <table className="w-full text-left text-sm md:min-w-[720px]">
              <caption className="sr-only">Registered learners and their progress</caption>
              <thead className="sr-only sticky top-0 z-10 bg-[#0f1624] text-slate-400 md:not-sr-only md:table-header-group">
                <tr>
                  <th scope="col" className="px-3 py-2">Name</th>
                  <th scope="col" className="px-3 py-2">Status</th>
                  <th scope="col" className="px-3 py-2">Joined</th>
                  <th scope="col" className="px-3 py-2">Last sign-in</th>
                  <th scope="col" className="px-3 py-2">Skills mastered</th>
                  <th scope="col" className="px-3 py-2"><span className="sr-only">Details</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {shownLearners.map((u) => (
                  <tr key={u.id} className={`block bg-[#131a26] p-2 text-slate-200 md:table-row md:bg-transparent md:p-0 ${selected?.id === u.id ? "md:bg-sky-500/5" : ""}`}>
                    <td data-label="Name" className={cell}>
                      <span className="font-medium text-slate-100">{u.name}</span>
                      <span className="block text-xs text-slate-400">{u.email}</span>
                    </td>
                    <td data-label="Status" className={cell}><StatusBadge tone={STATUS[u.status].tone}>{STATUS[u.status].label}</StatusBadge></td>
                    <td data-label="Joined" className={cell}>{when(u.createdAt)}</td>
                    <td data-label="Last sign-in" className={cell}>{when(u.lastSignInAt)}</td>
                    <td data-label="Skills mastered" className={cell}>{u.summary.skillsMastered}</td>
                    <td className={`${cell} md:text-right`}>
                      <button type="button" className="btn min-h-10 w-full px-3 md:w-auto" aria-pressed={selected?.id === u.id} ref={rowRef("registered", u.id)} onClick={() => pick("registered", u.id)}>
                        {selected?.id === u.id ? "Viewing" : "Details"}<span className="sr-only"> for {u.name}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : leadsError ? (
        <p role="alert" className="rounded-xl bg-rose-500/10 p-4 text-sm text-rose-200 ring-1 ring-rose-400/30">{leadsError}</p>
      ) : !leads ? (
        <LoadingState label="Loading demo visitors…" />
      ) : leads.total === 0 ? (
        <EmptyState title="No demo visitors have left their details yet." hint="Visitors who start the demo and share their details appear here." />
      ) : shownLeads.length === 0 ? (
        <EmptyState title="No demo visitors match these filters." hint={<button type="button" className="underline" onClick={clearFilters}>Clear filters</button>} />
      ) : (
        <div className="space-y-3">
          <div className="max-h-[70vh] overflow-auto rounded-xl ring-1 ring-white/10">
            <table className="w-full text-left text-sm md:min-w-[640px]">
              <caption className="sr-only">Demo visitors who left their details</caption>
              <thead className="sr-only sticky top-0 z-10 bg-[#0f1624] text-slate-400 md:not-sr-only md:table-header-group">
                <tr>
                  <th scope="col" className="px-3 py-2">Name</th>
                  <th scope="col" className="px-3 py-2">Email</th>
                  <th scope="col" className="px-3 py-2">Willingness</th>
                  <th scope="col" className="px-3 py-2">Joined</th>
                  <th scope="col" className="px-3 py-2"><span className="sr-only">Details</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {shownLeads.map((l) => (
                  <tr key={l.id} className={`block bg-[#131a26] p-2 text-slate-200 md:table-row md:bg-transparent md:p-0 ${selected?.id === l.id ? "md:bg-sky-500/5" : ""}`}>
                    <td data-label="Name" className={cell}>
                      <span className="font-medium text-slate-100">{l.name}</span>
                      <span className="ml-2 align-middle"><StatusBadge tone="demo">Demo</StatusBadge></span>
                    </td>
                    <td data-label="Email" className={cell}>{l.email}</td>
                    <td data-label="Willingness" className={cell}>{WILLINGNESS[l.willingness] ?? l.willingness}</td>
                    <td data-label="Joined" className={cell}>{when(l.createdAt)}</td>
                    <td className={`${cell} md:text-right`}>
                      <button type="button" className="btn min-h-10 w-full px-3 md:w-auto" aria-pressed={selected?.id === l.id} ref={rowRef("demo", l.id)} onClick={() => pick("demo", l.id)}>
                        {selected?.id === l.id ? "Viewing" : "Details"}<span className="sr-only"> for {l.name}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {leads.matched > leadItems.length && (
            <div className="flex items-center justify-between gap-3 text-sm text-slate-400">
              <span>Showing {leadItems.length} of {leads.matched}</span>
              <button type="button" className="btn min-h-10 px-3" onClick={() => setLeadPage((p) => p + 1)}>Load more</button>
            </div>
          )}
        </div>
      )}

      {selectedUser && (
        <section ref={panelRef} tabIndex={-1} aria-labelledby="learner-details-title" className="max-h-[80vh] space-y-4 overflow-y-auto rounded-xl bg-[#131a26] p-4 ring-1 ring-white/10 focus:outline-none">
          <header className="sticky top-0 z-10 -mx-4 -mt-4 flex flex-wrap items-start justify-between gap-3 border-b border-white/10 bg-[#131a26] p-4">
            <div className="space-y-1">
              <h4 id="learner-details-title" className="text-base font-semibold text-slate-100">{selectedUser.name}</h4>
              <p className="text-sm text-slate-400">{selectedUser.email}</p>
            </div>
            <button type="button" className="btn min-h-10 px-3" onClick={closePanel}>Close details</button>
          </header>
          <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
            <div><dt className="text-xs text-slate-400">Status</dt><dd><StatusBadge tone={STATUS[selectedUser.status].tone}>{STATUS[selectedUser.status].label}</StatusBadge></dd></div>
            <div><dt className="text-xs text-slate-400">Group</dt><dd className="text-slate-200">{selectedUser.group ?? "None"}</dd></div>
            <div><dt className="text-xs text-slate-400">Joined</dt><dd className="text-slate-200">{when(selectedUser.createdAt)}</dd></div>
            <div><dt className="text-xs text-slate-400">Last sign-in</dt><dd className="text-slate-200">{when(selectedUser.lastSignInAt)}</dd></div>
          </dl>
          <div className="flex flex-wrap gap-2">
            {confirming?.id === selectedUser.id ? (
              <>
                <span className="w-full text-sm text-amber-200">{confirming.action === "signout" ? "Sign out this learner on every device?" : "Disable this account? The learner cannot sign in until you enable it."}</span>
                <button type="button" className="btn min-h-10 px-3" onClick={() => void run(selectedUser, confirming.action)} disabled={busy === selectedUser.id}
                  aria-label={`Confirm: ${confirmLabel(selectedUser, confirming.action)}`}>
                  Confirm {confirming.action === "signout" ? "sign out" : "disable"}
                </button>
                <button type="button" className="btn min-h-10 px-3" onClick={() => setConfirming(null)}>Cancel</button>
              </>
            ) : (
              <>
                {(selectedUser.status === "approved" || selectedUser.status === "paused") && (
                  <button type="button" className="btn min-h-10 px-3" disabled={busy === selectedUser.id}
                    onClick={() => setConfirming({ id: selectedUser.id, action: "signout" })}>
                    Sign out everywhere<span className="sr-only"> for {selectedUser.name}</span>
                  </button>
                )}
                {selectedUser.status === "approved" && (
                  <button type="button" className="btn min-h-10 px-3" disabled={busy === selectedUser.id}
                    onClick={() => setConfirming({ id: selectedUser.id, action: "disable" })}>
                    Disable<span className="sr-only"> {selectedUser.name}</span>
                  </button>
                )}
                {selectedUser.status === "disabled" && (
                  <button type="button" className="btn btn-primary min-h-10 px-3" disabled={busy === selectedUser.id}
                    onClick={() => void run(selectedUser, "enable")}>
                    Enable<span className="sr-only"> {selectedUser.name}</span>
                  </button>
                )}
                <button type="button" className="btn min-h-10 px-3" aria-pressed={showReport} onClick={() => setShowReport((v) => !v)}>
                  {showReport ? "Hide report" : "View report"}<span className="sr-only"> for {selectedUser.name}</span>
                </button>
              </>
            )}
          </div>
          {showReport && <LearnerReport key={selectedUser.id} userId={selectedUser.id} onGroupSaved={() => void load()} />}
        </section>
      )}

      {selectedLead && (
        <section ref={panelRef} tabIndex={-1} aria-labelledby="lead-details-title" className="max-h-[80vh] space-y-4 overflow-y-auto rounded-xl bg-[#131a26] p-4 ring-1 ring-white/10 focus:outline-none">
          <header className="sticky top-0 z-10 -mx-4 -mt-4 flex flex-wrap items-start justify-between gap-3 border-b border-white/10 bg-[#131a26] p-4">
            <div className="space-y-1">
              <h4 id="lead-details-title" className="text-base font-semibold text-slate-100">{selectedLead.name}</h4>
              <p className="text-sm text-slate-400">Demo visitor</p>
            </div>
            <button type="button" className="btn min-h-10 px-3" onClick={closePanel}>Close details</button>
          </header>
          <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
            <div><dt className="text-xs text-slate-400">Email</dt><dd className="break-all text-slate-200">{selectedLead.email}</dd></div>
            <div><dt className="text-xs text-slate-400">Phone</dt><dd className="text-slate-200">{selectedLead.phone ?? "Not given"}</dd></div>
            <div><dt className="text-xs text-slate-400">Willingness to join</dt><dd className="text-slate-200">{WILLINGNESS[selectedLead.willingness] ?? selectedLead.willingness}</dd></div>
            <div><dt className="text-xs text-slate-400">Marketing messages</dt><dd className="text-slate-200">{selectedLead.marketingConsent ? "Agreed to receive offers and updates" : "Did not agree to receive offers and updates"}</dd></div>
            <div><dt className="text-xs text-slate-400">Joined</dt><dd className="text-slate-200">{when(selectedLead.createdAt)}</dd></div>
          </dl>
        </section>
      )}
    </div>
  );
}
