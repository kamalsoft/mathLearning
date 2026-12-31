"use client";

import { useState, type FormEvent } from "react";
import { errorTagLabel, type ClientAssignment, type ClientSubmission } from "@/lib/assignmentView";
import TeacherReview from "./TeacherReview";
import SubmitButton from "@/components/ui/SubmitButton";

const UPLOAD_TYPES = ["image/jpeg", "image/png", "application/pdf"];
const UPLOAD_MAX_BYTES = 5 * 1024 * 1024;

// Shows the learner's latest submission (read-only) with teacher notes, or the answer form when none exists.
// The review form is for admins only; the server answers learners' review attempts with 403.
export default function SubmissionPanel({ assignment, canReview, onChanged }: {
  assignment: ClientAssignment;
  canReview: boolean;
  onChanged: (s: ClientSubmission) => void;
}) {
  const latest = assignment.submissions[assignment.submissions.length - 1];
  if (!latest) return <SubmitForm assignment={assignment} onSubmitted={onChanged} />;
  return (
    <div className="space-y-6">
      <SubmissionResult assignment={assignment} submission={latest} />
      {canReview && <TeacherReview key={latest.id} assignmentId={assignment.id} submission={latest} onSaved={onChanged} />}
    </div>
  );
}

function SubmitForm({ assignment, onSubmitted }: { assignment: ClientAssignment; onSubmitted: (s: ClientSubmission) => void }) {
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onFile = (f: File | null) => {
    setFileError(null);
    if (f && !UPLOAD_TYPES.includes(f.type)) {
      setFileError("Upload a JPEG, PNG or PDF file.");
      setFile(null);
      return;
    }
    if (f && f.size > UPLOAD_MAX_BYTES) {
      setFileError("This file is larger than 5 MB. Choose a smaller file.");
      setFile(null);
      return;
    }
    setFile(f);
  };

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (fileError) return;
    setBusy(true);
    setError(null);
    const body = new FormData();
    body.append("answers", JSON.stringify(assignment.items.map((it) => ({ n: it.n, submitted: (answers[it.n] ?? "").trim() }))));
    if (file) body.append("file", file);
    try {
      const res = await fetch(`/api/assignments/${assignment.id}/submissions`, { method: "POST", body });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not submit the assignment.");
      onSubmitted(data as ClientSubmission);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit the assignment.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-5 rounded-xl bg-[#0b0f17] p-4 ring-1 ring-white/10" aria-label="Answer form">
      <h3 className="text-base font-semibold">Your answers</h3>
      <p className="text-sm text-slate-400">Work on the printed sheet first, then type each answer here. You can upload a photo or PDF of your sheet (optional).</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {assignment.items.map((it) => {
          const id = `ans-${assignment.id}-${it.n}`;
          return (
            <div key={it.n} className="space-y-1">
              <label htmlFor={id} className="block text-sm">Item {it.n} · <span className="font-mono">{it.prompt}</span></label>
              <input id={id} type="text" inputMode="numeric" autoComplete="off" className="field min-h-10 w-full font-mono"
                value={answers[it.n] ?? ""} onChange={(e) => setAnswers({ ...answers, [it.n]: e.target.value })} />
            </div>
          );
        })}
      </div>
      <div className="space-y-1">
        <label htmlFor={`upload-${assignment.id}`} className="block text-sm">Upload your work (optional, JPEG, PNG or PDF, up to 5 MB)</label>
        <input id={`upload-${assignment.id}`} type="file" accept="image/jpeg,image/png,application/pdf" aria-describedby={fileError ? `upload-err-${assignment.id}` : undefined}
          className="block min-h-10 text-sm text-slate-300 file:mr-3 file:min-h-10 file:rounded-lg file:border-0 file:bg-white/10 file:px-4 file:text-slate-200"
          onChange={(e) => onFile(e.target.files?.[0] ?? null)} />
        {fileError && <p id={`upload-err-${assignment.id}`} role="alert" className="text-sm text-amber-300">{fileError}</p>}
      </div>
      <SubmitButton busy={busy} label="Submit for checking" busyLabel="Checking…" disabled={!!fileError} className="min-h-10" />
      {error && <p role="alert" className="text-sm text-amber-300">{error}</p>}
    </form>
  );
}

function SubmissionResult({ assignment, submission }: { assignment: ClientAssignment; submission: ClientSubmission }) {
  const prompt = (n: number) => assignment.items.find((it) => it.n === n)?.prompt ?? "";
  const statusText = submission.status === "reviewed" ? "Status: Reviewed" : "Status: Submitted, awaiting teacher review";
  return (
    <section aria-label="Submission result" className="space-y-4">
      <div className="space-y-1">
        <h3 className="text-base font-semibold">Your submission</h3>
        <p className="text-sm">Score: <span className="font-mono">{submission.score} of {submission.total}</span> ({submission.percent}%)</p>
        <p className="text-sm text-slate-300">{statusText}</p>
        <p className="text-xs text-slate-400">Submitted {new Date(submission.submittedAt).toLocaleString()}</p>
        {submission.upload && (
          <p className="text-sm">
            Uploaded file: {submission.upload.originalName} ·{" "}
            <a className="text-sky-300 underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400" href={`/api/assignments/${assignment.id}/submissions/${submission.id}/file`} target="_blank" rel="noopener noreferrer">Open file</a>
          </p>
        )}
      </div>

      {submission.status === "reviewed" && (
        <div className="space-y-2 rounded-xl bg-sky-500/10 p-4 ring-1 ring-sky-400/30">
          <h4 className="font-semibold">Teacher&apos;s notes</h4>
          {submission.teacher.overall && <p className="text-sm whitespace-pre-line">{submission.teacher.overall}</p>}
          {Object.keys(submission.teacher.items).length === 0 && !submission.teacher.overall && <p className="text-sm text-slate-400">No written notes.</p>}
        </div>
      )}

      <ol className="space-y-2">
        {submission.perItem.map((r) => (
          <li key={r.n} className="rounded-lg bg-[#0b0f17] p-3 text-sm ring-1 ring-white/10">
            <p className="font-mono">Item {r.n} · {prompt(r.n)}</p>
            <p>Your answer: <span className="font-mono">{r.submitted || "(blank)"}</span> · <strong>{r.correct ? "Correct" : "Incorrect"}</strong></p>
            {!r.correct && r.errorTag && <p className="text-slate-300">Error: {errorTagLabel(r.errorTag)}</p>}
            {submission.teacher.items[String(r.n)] && (
              <p className="mt-1 whitespace-pre-line text-sky-200">Teacher: {submission.teacher.items[String(r.n)]}</p>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
