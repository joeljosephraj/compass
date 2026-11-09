"use client";

import { useState } from "react";
import { update, useAppState, useHydrated, useNow } from "@/lib/store";
import { addDays, dayKey, fmtDay, logicalDay, uid } from "@/lib/dates";
import { bestStreak, isGood, isPlanned, markOf, setMark, setNote, streak } from "@/lib/habits";
import PracticeList from "@/components/PracticeList";
import type { AppState, Habit } from "@/lib/types";

const DAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];

function Strip({ state, h, day, n = 14 }: { state: AppState; h: Habit; day: Date; n?: number }) {
  return (
    <div className="strip" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => {
        const d = addDays(day, i - n + 1);
        const m = markOf(state, h.id, dayKey(d));
        const cls = isGood(m) ? "good" : m === "struggled" || m === "missed" ? "bad" : isPlanned(h, d) ? "" : "off";
        return <span key={i} className={`cell ${cls}`} title={dayKey(d)} />;
      })}
    </div>
  );
}

function ChastityCard({ state, h, day, isToday }: { state: AppState; h: Habit; day: Date; isToday: boolean }) {
  const key = dayKey(day);
  const mark = markOf(state, h.id, key);
  const note = state.habitNotes[key]?.[h.id] ?? "";
  const s = streak(state, h, day);
  const best = bestStreak(state, h);
  return (
    <div className="card chastity">
      <div className="header-row">
        <div>
          <div className="title" style={{ fontWeight: 600 }}>{h.name}</div>
          <div className="meta small muted">Private. Only stored on this device.</div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div className="num">{s}</div>
          <div className="small muted">{s === 1 ? "day" : "days"}{best > s ? ` · best ${best}` : ""}</div>
        </div>
      </div>
      <div className="seg wrap" style={{ marginTop: 12 }} role="group" aria-label={`${h.name} ${isToday ? "today" : key}`}>
        <button type="button" aria-pressed={mark === "kept"} className={mark === "kept" ? "on-good" : ""} onClick={() => setMark(h.id, key, mark === "kept" ? undefined : "kept")}>
          Kept {isToday ? "today" : "this day"}
        </button>
        <button type="button" aria-pressed={mark === "struggled"} className={mark === "struggled" ? "on-muted" : ""} onClick={() => setMark(h.id, key, mark === "struggled" ? undefined : "struggled")}>
          Struggled
        </button>
      </div>
      {mark === "struggled" && (
        <p className="small" style={{ marginTop: 10 }}>
          A fall doesn&apos;t undo your effort. Get back up, bring it to Confession when you can, and start again tomorrow. &quot;My grace is sufficient for you.&quot; (2 Cor 12:9)
        </p>
      )}
      <Strip state={state} h={h} day={day} n={30} />
      <label className="field" style={{ marginTop: 10 }}>
        Note (what helped, what triggered it)
        <textarea value={note} onChange={(e) => setNote(h.id, key, e.target.value)} style={{ minHeight: 60 }} />
      </label>
    </div>
  );
}

function HabitEditor({ h, onDone }: { h?: Habit; onDone: () => void }) {
  const [name, setName] = useState(h?.name ?? "");
  const [days, setDays] = useState<number[]>(h?.days ?? []);
  const [time, setTime] = useState(h?.time ?? "");
  const [minutes, setMinutes] = useState(String(h?.minutes ?? 60));
  const [hide, setHide] = useState(Boolean(h?.hideOnToday));

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const next: Habit = {
      id: h?.id ?? uid(),
      kind: h?.kind ?? "check",
      name: name.trim(),
      days: days.length === 7 ? [] : [...days].sort(),
      time: time || undefined,
      minutes: time ? Math.max(5, Number(minutes) || 60) : undefined,
      hideOnToday: hide,
    };
    update((s) => ({ ...s, habits: h ? s.habits.map((x) => (x.id === h.id ? next : x)) : [...s.habits, next] }));
    onDone();
  };

  return (
    <form className="card stack" onSubmit={save}>
      <label className="field">
        Name
        <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Angelus, Run, Read 20 pages" required />
      </label>
      <div className="field">
        Days (none selected = every day)
        <div className="daychips">
          {DAY_LETTERS.map((l, i) => (
            <button
              key={i}
              type="button"
              aria-pressed={days.includes(i)}
              className={days.includes(i) ? "on" : ""}
              onClick={() => setDays(days.includes(i) ? days.filter((d) => d !== i) : [...days, i])}
            >
              {l}
            </button>
          ))}
        </div>
      </div>
      <div className="grid2">
        <label className="field">
          Time (optional)
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </label>
        <label className="field">
          Minutes
          <input type="text" inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} disabled={!time} />
        </label>
      </div>
      <label className="row" style={{ padding: 0, minHeight: 0 }}>
        <input type="checkbox" className="check" checked={hide} onChange={(e) => setHide(e.target.checked)} />
        <span className="small">Hide from the Today screen</span>
      </label>
      <div className="btnrow">
        <button className="btn primary small" type="submit">Save</button>
        {h && h.kind !== "chastity" && (
          <button
            type="button"
            className="btn small danger"
            onClick={() => {
              if (confirm(`Delete ${h.name}? Its history is kept but hidden.`)) {
                update((s) => ({ ...s, habits: s.habits.filter((x) => x.id !== h.id) }));
                onDone();
              }
            }}
          >
            Delete
          </button>
        )}
        <button type="button" className="btn ghost small" onClick={onDone}>Cancel</button>
      </div>
    </form>
  );
}

export default function Habits() {
  const state = useAppState();
  const hydrated = useHydrated();
  const now = useNow();
  const [offset, setOffset] = useState(0);
  const [editing, setEditing] = useState<string | null>(null);
  if (!hydrated || !now) return null;

  const today = logicalDay(now);
  const day = addDays(today, offset);
  const key = dayKey(day);
  const isToday = offset === 0;
  const checks = state.habits.filter((h) => h.kind === "check");
  const chastity = state.habits.filter((h) => h.kind === "chastity");
  const planned = checks.filter((h) => isPlanned(h, day));
  const doneCount = planned.filter((h) => isGood(markOf(state, h.id, key))).length;

  return (
    <>
      <div className="header-row" style={{ alignItems: "center" }}>
        <button className="btn ghost" aria-label="Previous day" onClick={() => setOffset(offset - 1)}>‹</button>
        <div style={{ textAlign: "center", flex: 1 }}>
          <h1 style={{ fontSize: "1.4rem" }}>{isToday ? "Habits" : fmtDay(day)}</h1>
          <p className="small muted">{isToday ? fmtDay(day) : <button className="btn ghost small" onClick={() => setOffset(0)}>Back to today</button>}</p>
        </div>
        <button className="btn ghost" aria-label="Next day" onClick={() => setOffset(Math.min(0, offset + 1))} disabled={isToday}>›</button>
      </div>

      <h2>Prayer</h2>
      <PracticeList date={day} />

      <h2>
        Habits {planned.length > 0 && <span style={{ textTransform: "none", letterSpacing: 0 }}>· {doneCount} of {planned.length}</span>}
      </h2>
      <div className="list">
        {checks.map((h) => {
          const m = markOf(state, h.id, key);
          const s = streak(state, h, day);
          const plannedToday = isPlanned(h, day);
          if (editing === h.id) return null;
          return (
            <div className={`row${isGood(m) ? " done" : ""}`} key={h.id}>
              <input type="checkbox" className="check" aria-label={h.name} checked={isGood(m)} onChange={() => setMark(h.id, key, isGood(m) ? undefined : "done")} />
              <div className="grow">
                <div className="title">{h.name}</div>
                <div className="meta">
                  {s > 0 ? `${s}-day streak` : plannedToday ? "Start a streak" : "Not planned today"}
                  {h.time ? ` · ${h.time}` : ""}
                </div>
                <Strip state={state} h={h} day={day} />
              </div>
              <button className="btn ghost small" onClick={() => setEditing(h.id)}>Edit</button>
            </div>
          );
        })}
      </div>
      {editing && editing !== "new" && checks.some((h) => h.id === editing) && (
        <div style={{ marginTop: 10 }}>
          <HabitEditor h={state.habits.find((h) => h.id === editing)} onDone={() => setEditing(null)} />
        </div>
      )}
      {editing === "new" ? (
        <div style={{ marginTop: 10 }}>
          <HabitEditor onDone={() => setEditing(null)} />
        </div>
      ) : (
        <button className="btn ghost" style={{ paddingLeft: 0, marginTop: 6 }} onClick={() => setEditing("new")}>
          + Add a habit
        </button>
      )}

      {chastity.map((h) => (
        <section key={h.id}>
          <h2 style={{ display: "flex", justifyContent: "space-between" }}>
            <span>Purity of heart</span>
            <button className="btn ghost small" style={{ minHeight: 0, padding: 0 }} onClick={() => setEditing(editing === h.id ? null : h.id)}>
              {editing === h.id ? "Close" : "Rename"}
            </button>
          </h2>
          {editing === h.id ? <HabitEditor h={h} onDone={() => setEditing(null)} /> : <ChastityCard state={state} h={h} day={day} isToday={isToday} />}
        </section>
      ))}
    </>
  );
}
