"use client";

import { useState } from "react";
import ApprovalsView from "./ApprovalsView";
import LearnersView from "./LearnersView";
import RulesView from "./RulesView";
import PathView from "./PathView";
import MessagesView from "./MessagesView";
import DemoAccessView from "./DemoAccessView";
import AutomationsView from "./AutomationsView";
import AssignmentsView from "./AssignmentsView";
import AdminShell, { type AdminNavGroup } from "./ui/AdminShell";
import KineticText from "@/components/ui/KineticText";

const NAV_GROUPS: AdminNavGroup[] = [
  { label: "People", items: [
    { id: "approvals", label: "Approvals" },
    { id: "learners", label: "Learners" },
    { id: "messages", label: "Messages" },
  ] },
  { label: "Learning", items: [
    { id: "assignments", label: "Assignments" },
  ] },
  { label: "Settings", items: [
    { id: "path", label: "Learning path" },
    { id: "rules", label: "Rules" },
    { id: "demo", label: "Demo access" },
    { id: "automations", label: "Automations" },
  ] },
];
type ViewId = (typeof NAV_GROUPS)[number]["items"][number]["id"];

// Rendered only when the signed-in user is an admin. Each view handles its own 403 with a friendly message.
export default function AdminPanel() {
  const [view, setView] = useState<ViewId>("approvals");
  return (
    <section aria-labelledby="admin-title" className="space-y-6">
      <div className="space-y-1">
        <h2 id="admin-title" className="text-xl font-semibold text-slate-100"><KineticText text="Admin console" /></h2>
        <p className="text-sm text-slate-400">Approve sign-ups, review learners, set level rules and the learning path, assign work, and send messages.</p>
      </div>
      <AdminShell groups={NAV_GROUPS} active={view} onSelect={(id) => setView(id as ViewId)}>
        <div id="admin-view">
          {view === "approvals" && <ApprovalsView />}
          {view === "learners" && <LearnersView />}
          {view === "rules" && <RulesView />}
          {view === "path" && <PathView />}
          {view === "messages" && <MessagesView />}
          {view === "demo" && <DemoAccessView />}
          {view === "automations" && <AutomationsView />}
          {view === "assignments" && <AssignmentsView />}
        </div>
      </AdminShell>
    </section>
  );
}
