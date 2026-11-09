"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { update, useAppState, useHydrated, useNow } from "@/lib/store";
import { addDays, dayKey, fmtShortDay, fromDayKey, logicalDay } from "@/lib/dates";
import { askTutor, buildPlan, ingestFile, toggleBlock } from "@/lib/study";
import { deleteDocText } from "@/lib/docstore";
import type { Module, StudyBlock, TopicStatus } from "@/lib/types";

const NEXT_STATUS: Record<TopicStatus, TopicStatus> = { todo: "learning", learning: "done", done: "todo" };
const STATUS_TEXT: Record<TopicStatus, string> = { todo: "Not started", learning: "Learning", done: "Know it" };

interface UploadRow {
  name: string;
  state: "reading" | "done" | "error";
  message?: string;
}

function daysUntil(due: string, today: string) {
  return Math.round((fromDayKey(due).getTime() - fromDayKey(today).getTime()) / 86400000);
}

function PasscodeCard() {
  const state = useAppState();
  const [value, setValue] = useState("");
  if (state.passcode) return null;
  return (
    <form
      className="card stack"
      style={{ marginTop: 14 }}
      onSubmit={(e) => {
        e.preventDefault();
        update((s) => ({ ...s, passcode: value.trim() }));
      }}
    >
      <div>
        <strong>Unlock the study assistant</strong>
        <p className="small muted">Enter the passcode you set as APP_PASSCODE in Vercel. You only do this once on each device.</p>
      </div>
      <div className="inline-add" style={{ marginTop: 0 }}>
        <input type="password" aria-label="AI passcode" value={value} onChange={(e) => setValue(e.target.value)} autoComplete="current-password" />
        <button className="btn small primary" type="submit">Save</button>
      </div>
    </form>
  );
}

function BlockRow({ b }: { b: StudyBlock }) {
  return (
    <label className={`row${b.done ? " done" : ""}`} style={{ cursor: "pointer" }}>
      <span className="time">{b.start}</span>
      <div className="grow">
        <div className="title">
          {b.moduleCode}: {b.topic}
        </div>
        <div className="meta">
          {b.activity} · until {b.end}
        </div>
      </div>
      <input type="checkbox" className="check" checked={b.done} onChange={() => toggleBlock(b.id)} />
    </label>
  );
}

function ModuleCard({ m, today }: { m: Module; today: string }) {
  const [open, setOpen] = useState(false);
  const known = m.topics.filter((t) => t.status === "done").length;
  const learning = m.topics.filter((t) => t.status === "learning").length;
  const patchTopic = (id: string) =>
    update((s) => ({
      ...s,
      modules: s.modules.map((x) => (x.id === m.id ? { ...x, topics: x.topics.map((t) => (t.id === id ? { ...t, status: NEXT_STATUS[t.status] } : t)) } : x)),
    }));

  return (
    <div className="card">
      <button className="task-main" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="title" style={{ fontWeight: 600 }}>
          {m.code}
          {m.name ? ` · ${m.name}` : ""}
        </span>
        <span className="meta small muted" style={{ display: "block" }}>
          {m.topics.length} topics · {known} known · {learning} in progress · {m.docs.length} {m.docs.length === 1 ? "file" : "files"}
        </span>
      </button>
      {m.topics.length > 0 && (
        <div className="progress" aria-hidden="true">
          <div style={{ width: `${((known + learning * 0.5) / m.topics.length) * 100}%` }} />
        </div>
      )}
      {m.assessments.length > 0 && (
        <div className="pills">
          {[...m.assessments]
            .sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999"))
            .map((a) => {
              const d = a.due ? daysUntil(a.due, today) : null;
              const tone = d === null ? "" : d < 0 ? "" : d <= 7 ? "bad" : d <= 14 ? "warn" : "";
              return (
                <span key={a.id} className={`pill ${tone}`} title={a.notes}>
                  {a.title}
                  {a.weight != null ? ` · ${a.weight}%` : ""}
                  {a.due ? ` · ${d! < 0 ? "past" : fmtShortDay(fromDayKey(a.due))}` : " · date?"}
                </span>
              );
            })}
        </div>
      )}
      {open && (
        <div className="steps">
          {m.summary && <p className="small" style={{ marginBottom: 8 }}>{m.summary}</p>}
          <p className="small muted" style={{ marginBottom: 4 }}>Tap a topic to update how well you know it. The plan uses this.</p>
          {m.topics.map((t) => (
            <button key={t.id} className={`topic ${t.status}`} onClick={() => patchTopic(t.id)}>
              <span className="grow">
                {t.week != null && <span className="muted">Wk {t.week} · </span>}
                {t.title}
              </span>
              <span className={`pill ${t.status === "done" ? "good" : t.status === "learning" ? "accent" : ""}`}>{STATUS_TEXT[t.status]}</span>
            </button>
          ))}
          <h2 style={{ marginTop: 16 }}>Files</h2>
          {m.docs.map((d) => (
            <div className="step" key={d.id}>
              <span className="small">
                {d.name} <span className="muted">({d.kind})</span>
              </span>
              <button
                className="btn ghost small"
                aria-label={`Remove ${d.name}`}
                onClick={() => {
                  deleteDocText(d.id);
                  update((s) => ({ ...s, modules: s.modules.map((x) => (x.id === m.id ? { ...x, docs: x.docs.filter((y) => y.id !== d.id) } : x)) }));
                }}
              >
                ✕
              </button>
            </div>
          ))}
          <button
            className="btn small danger"
            style={{ marginTop: 10 }}
            onClick={() => {
              if (!confirm(`Remove ${m.code} and its summaries?`)) return;
              m.docs.forEach((d) => deleteDocText(d.id));
              update((s) => ({ ...s, modules: s.modules.filter((x) => x.id !== m.id) }));
            }}
          >
            Remove module
          </button>
        </div>
      )}
    </div>
  );
}

export default function Study() {
  const state = useAppState();
  const hydrated = useHydrated();
  const now = useNow();
  const fileRef = useRef<HTMLInputElement>(null);
  const [target, setTarget] = useState<string>("");
  const [uploads, setUploads] = useState<UploadRow[]>([]);
  const [planning, setPlanning] = useState(false);
  const [planError, setPlanError] = useState("");
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState("");
  const [suggestedReplan, setSuggestedReplan] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  if (!hydrated || !now) return null;

  const day = logicalDay(now);
  const today = dayKey(day);
  const plan = state.plan;
  const upcoming = (plan?.blocks ?? []).filter((b) => b.date >= today).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  const todays = upcoming.filter((b) => b.date === today);
  const later = upcoming.filter((b) => b.date > today);
  const laterDays = Array.from(new Set(later.map((b) => b.date)));
  const assessments = state.modules
    .flatMap((m) => m.assessments.map((a) => ({ ...a, code: m.code })))
    .filter((a) => a.due && a.due >= today)
    .sort((a, b) => a.due!.localeCompare(b.due!));

  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    const list = Array.from(files);
    setUploads(list.map((f) => ({ name: f.name, state: "reading" })));
    // One at a time keeps memory low on a phone and stays inside API rate limits.
    for (const [i, f] of list.entries()) {
      try {
        const r = await ingestFile(f, target || undefined);
        setUploads((u) =>
          u.map((x, j) =>
            j === i ? { ...x, state: "done", message: `${r.module}: ${r.topics} topics, ${r.assessments} assessments${r.truncated ? " (very long, only the first part was read)" : ""}` } : x,
          ),
        );
      } catch (e) {
        setUploads((u) => u.map((x, j) => (j === i ? { ...x, state: "error", message: e instanceof Error ? e.message : "Failed" } : x)));
      }
    }
    if (fileRef.current) fileRef.current.value = "";
  };

  const makePlan = async (instruction?: string) => {
    setPlanning(true);
    setPlanError("");
    try {
      await buildPlan(instruction);
      setSuggestedReplan(null);
    } catch (e) {
      setPlanError(e instanceof Error ? e.message : "Couldn't build a plan");
    } finally {
      setPlanning(false);
    }
  };

  const ask = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = question.trim();
    if (!q) return;
    setAsking(true);
    setAskError("");
    try {
      const r = await askTutor(q);
      setQuestion("");
      setSuggestedReplan(r.replan);
    } catch (err) {
      setAskError(err instanceof Error ? err.message : "Couldn't answer");
    } finally {
      setAsking(false);
    }
  };

  return (
    <>
      <h1>Study</h1>
      <p className="sub">Your catch-up plan, built from your own slides and module overviews.</p>
      <PasscodeCard />

      {assessments.length > 0 && (
        <>
          <h2>Coming up</h2>
          <div className="list">
            {assessments.slice(0, 5).map((a) => {
              const d = daysUntil(a.due!, today);
              return (
                <div className="row" key={a.id}>
                  <div className="grow">
                    <div className="title">
                      {a.code}: {a.title}
                    </div>
                    <div className="meta">
                      {a.type}
                      {a.weight != null ? ` · ${a.weight}% of module` : ""}
                    </div>
                  </div>
                  <span className={`pill ${d <= 7 ? "bad" : d <= 14 ? "warn" : ""}`}>{d === 0 ? "Today" : d === 1 ? "Tomorrow" : `${d} days`}</span>
                </div>
              );
            })}
          </div>
        </>
      )}

      <h2>Today&apos;s study</h2>
      {plan ? (
        <>
          <div className="list">
            {todays.map((b) => (
              <BlockRow key={b.id} b={b} />
            ))}
            {todays.length === 0 && <div className="empty">No study blocks left today.</div>}
          </div>
          <details className="card" style={{ marginTop: 10 }}>
            <summary>The plan, and why</summary>
            <p className="small" style={{ marginTop: 4 }}>{plan.summary}</p>
            <ol className="help" style={{ marginTop: 8 }}>
              {plan.priorities.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ol>
            <p className="small muted" style={{ marginTop: 8 }}>
              Made {new Date(plan.createdAt).toLocaleString("en-IE", { weekday: "short", hour: "2-digit", minute: "2-digit" })}
            </p>
          </details>
          {laterDays.length > 0 && (
            <>
              <button className="btn ghost" style={{ paddingLeft: 0 }} onClick={() => setShowAll(!showAll)}>
                {showAll ? "Hide" : "Show"} the next {laterDays.length} days
              </button>
              {showAll &&
                laterDays.map((d) => (
                  <section key={d}>
                    <h2>{d === dayKey(addDays(day, 1)) ? "Tomorrow" : fmtShortDay(fromDayKey(d))}</h2>
                    <div className="list">
                      {later
                        .filter((b) => b.date === d)
                        .map((b) => (
                          <BlockRow key={b.id} b={b} />
                        ))}
                    </div>
                  </section>
                ))}
            </>
          )}
        </>
      ) : (
        <div className="list">
          <div className="empty">{state.modules.length ? "No plan yet. Build one below." : "Add your module overviews and slides first, then build a plan."}</div>
        </div>
      )}
      <div className="btnrow" style={{ marginTop: 10 }}>
        <button className="btn primary" disabled={planning || state.modules.length === 0} onClick={() => makePlan()}>
          {planning ? "Planning… (up to a minute)" : plan ? "Rebuild my plan" : "Build my catch-up plan"}
        </button>
      </div>
      {planError && <p className="small" style={{ color: "var(--bad)", marginTop: 6 }}>{planError}</p>}
      <details style={{ marginTop: 6 }}>
        <summary>Study hours and times</summary>
        <div className="card grid2">
          <label className="field">
            Hours on weekdays
            <input
              type="text"
              inputMode="decimal"
              value={state.studyPrefs.weekdayHours}
              onChange={(e) => update((s) => ({ ...s, studyPrefs: { ...s.studyPrefs, weekdayHours: Number(e.target.value) || 0 } }))}
            />
          </label>
          <label className="field">
            Hours on weekends
            <input
              type="text"
              inputMode="decimal"
              value={state.studyPrefs.weekendHours}
              onChange={(e) => update((s) => ({ ...s, studyPrefs: { ...s.studyPrefs, weekendHours: Number(e.target.value) || 0 } }))}
            />
          </label>
          <label className="field">
            Not before
            <input type="time" value={state.studyPrefs.earliest} onChange={(e) => update((s) => ({ ...s, studyPrefs: { ...s.studyPrefs, earliest: e.target.value } }))} />
          </label>
          <label className="field">
            Not after
            <input type="time" value={state.studyPrefs.latest} onChange={(e) => update((s) => ({ ...s, studyPrefs: { ...s.studyPrefs, latest: e.target.value } }))} />
          </label>
        </div>
      </details>

      <h2>Ask your tutor</h2>
      <div className="chat">
        {state.tutorChat.slice(-6).map((t, i) => (
          <div key={i} className={`bubble ${t.role}`}>
            {t.text}
          </div>
        ))}
      </div>
      {suggestedReplan && (
        <div className="banner accent">
          Update your plan: {suggestedReplan}
          <div className="btnrow" style={{ marginTop: 8 }}>
            <button className="btn small primary" disabled={planning} onClick={() => makePlan(suggestedReplan)}>
              {planning ? "Updating…" : "Update plan"}
            </button>
            <button className="btn small ghost" onClick={() => setSuggestedReplan(null)}>No thanks</button>
          </div>
        </div>
      )}
      <form className="inline-add" onSubmit={ask}>
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Explain week 3, or: I'm sick tomorrow"
          aria-label="Ask your tutor"
        />
        <button className="btn small primary" disabled={asking}>
          {asking ? "…" : "Ask"}
        </button>
      </form>
      {askError && <p className="small" style={{ color: "var(--bad)", marginTop: 6 }}>{askError}</p>}

      <h2>Add notes and slides</h2>
      <div className="card stack">
        <label className="field">
          Which module?
          <select value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="">Work it out from the file</option>
            {state.modules.map((m) => (
              <option key={m.id} value={m.id}>
                {m.code} {m.name}
              </option>
            ))}
          </select>
        </label>
        <button className="btn block" onClick={() => fileRef.current?.click()} disabled={uploads.some((u) => u.state === "reading")}>
          {uploads.some((u) => u.state === "reading") ? "Reading files…" : "Choose files (PDF, PowerPoint, Word)"}
        </button>
        <input
          ref={fileRef}
          type="file"
          hidden
          multiple
          accept=".pdf,.pptx,.docx,.txt,.md,application/pdf"
          onChange={(e) => onFiles(e.target.files)}
        />
        <p className="small muted">
          Start with each module overview (it has the assessments and weights), then the lecture slides. Files stay on your phone; only the text is sent to
          Claude to be summarised.
        </p>
        {uploads.map((u, i) => (
          <div key={i} className="small">
            <strong>{u.state === "reading" ? "⏳" : u.state === "done" ? "✓" : "✕"}</strong> {u.name}
            {u.message && <div className={u.state === "error" ? "" : "muted"} style={u.state === "error" ? { color: "var(--bad)" } : undefined}>{u.message}</div>}
          </div>
        ))}
      </div>

      {state.modules.length > 0 && (
        <>
          <h2>Modules</h2>
          {state.modules.map((m) => (
            <ModuleCard key={m.id} m={m} today={today} />
          ))}
        </>
      )}

      <p className="small muted" style={{ marginTop: 20 }}>
        Deadlines you add by hand are in <Link href="/deadlines">Deadlines</Link> and the planner uses them too.
      </p>
    </>
  );
}
