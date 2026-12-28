"use client";

import { useState } from "react";
import ApprovalsView from "./ApprovalsView";
import LearnersView from "./LearnersView";
import RulesView from "./RulesView";
import PathView from "./PathView";
import MessagesView from "./MessagesView";
import DemoAccessView from "./DemoAccessView";

const VIEWS = [
  { id: "approvals", label: "Approvals" },
  { id: "learners", label: "Learners" },
  { id: "rules", label: "Rules" },
  { id: "path", label: "Learning path" },
  { id: "messages", label: "Messages" },
  { id: "demo", label: "Demo access" },
] as const;
type ViewId = (typeof VIEWS)[number]["id"];

// Rendered only when the signed-in user is an admin. Each view handles its own 403 with a friendly message.
export default function AdminPanel() {
  const [view, setView] = useState<ViewId>("approvals");
  return (
    <section aria-labelledby="admin-title" className="space-y-6">
      <div>
        <h2 id="admin-title" className="text-xl font-semibold">Admin console</h2>
        <p className="text-sm text-slate-400">Approve sign-ups, review learners, set level rules and the learning path, and send messages.</p>
      </div>
      <nav role="tablist" aria-label="Admin views" className="flex flex-wrap gap-2">
        {VIEWS.map((v) => (
          <button key={v.id} role="tab" id={`admin-tab-${v.id}`} aria-selected={view === v.id} aria-controls="admin-view"
            onClick={() => setView(v.id)}
            className={`min-h-10 rounded-lg px-4 py-2 text-sm ${view === v.id ? "bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/40" : "bg-[#131a26] text-slate-300 ring-1 ring-white/10 hover:text-slate-100"}`}>
            {v.label}
          </button>
        ))}
      </nav>
      <div id="admin-view" role="tabpanel" aria-labelledby={`admin-tab-${view}`}>
        {view === "approvals" && <ApprovalsView />}
        {view === "learners" && <LearnersView />}
        {view === "rules" && <RulesView />}
        {view === "path" && <PathView />}
        {view === "messages" && <MessagesView />}
        {view === "demo" && <DemoAccessView />}
      </div>
    </section>
  );
}
