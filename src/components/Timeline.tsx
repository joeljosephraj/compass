"use client";

import { useState } from "react";
import { update, useAppState } from "@/lib/store";
import { dayKey, fmtTime, uid } from "@/lib/dates";
import { buildTimeline, type TimelineItem } from "@/lib/timeline";
import { isGood, markOf, setMark } from "@/lib/habits";
import { buildPlan, toggleBlock } from "@/lib/study";

const KIND_LABEL: Record<TimelineItem["kind"], string> = {
  class: "Class",
  event: "Event",
  oneoff: "Event",
  habit: "Habit",
  study: "Study",
};

export function AddEventForm({ day, onDone }: { day: Date; onDone: (clashes: number) => void }) {
  const state = useAppState();
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(dayKey(day));
  const [start, setStart] = useState("12:00");
  const [end, setEnd] = useState("13:00");
  const [location, setLocation] = useState("");

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || end <= start) return;
    const clashes = (state.plan?.blocks ?? []).filter((b) => b.date === date && !b.done && b.start < end && b.end > start).length;
    update((s) => ({ ...s, oneOffs: [...s.oneOffs, { id: uid(), title: title.trim(), date, start, end, location: location.trim() || undefined }] }));
    onDone(clashes);
  };

  return (
    <form className="card stack" onSubmit={save}>
      <label className="field">
        What
        <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Society meeting, dentist, shift" required />
      </label>
      <div className="grid2">
        <label className="field">
          Date
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </label>
        <label className="field">
          Where
          <input type="text" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Optional" />
        </label>
        <label className="field">
          Starts
          <input type="time" value={start} onChange={(e) => setStart(e.target.value)} />
        </label>
        <label className="field">
          Ends
          <input type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
        </label>
      </div>
      <div className="btnrow">
        <button className="btn primary small" type="submit">Add event</button>
        <button type="button" className="btn ghost small" onClick={() => onDone(-1)}>Cancel</button>
      </div>
    </form>
  );
}

/** The day's combined schedule: classes, events, habits with a time, and study blocks, each tickable where it makes sense. */
export default function Timeline({ day, now, compact = false }: { day: Date; now: Date; compact?: boolean }) {
  const state = useAppState();
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const key = dayKey(day);
  const items = buildTimeline(state, day).filter((i) => !(i.kind === "habit" && state.habits.find((h) => h.id === i.ref)?.hideOnToday));
  const nextUp = items.find((i) => !i.allDay && i.end > now);

  const replan = async (instruction: string) => {
    setBusy(true);
    try {
      await buildPlan(instruction);
      setNotice("Plan reshuffled around your new event.");
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Couldn't reshuffle");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="list">
        {items.map((i) => {
          const past = !i.allDay && i.end < now;
          const isNow = !i.allDay && i.start <= now && i.end > now;
          const block = i.kind === "study" ? state.plan?.blocks.find((b) => b.id === i.ref) : undefined;
          const habitDone = i.kind === "habit" && i.ref ? isGood(markOf(state, i.ref, key)) : false;
          const done = Boolean(block?.done) || habitDone;
          return (
            <div className={`row tl-${i.kind}${isNow ? " now" : ""}${past && !done ? " past" : ""}${done ? " done" : ""}`} key={i.id}>
              <span className="time">{i.allDay ? "All day" : fmtTime(i.start)}</span>
              <span className="tl-bar" aria-hidden="true" />
              <div className="grow">
                <div className="title">{i.title}</div>
                <div className="meta">
                  {!i.allDay && `${fmtTime(i.start)} to ${fmtTime(i.end)}`}
                  {i.detail ? ` · ${i.detail}` : ""}
                </div>
              </div>
              {(i.kind === "study" || i.kind === "habit") && (
                <input
                  type="checkbox"
                  className="check"
                  aria-label={`Done: ${i.title}`}
                  checked={done}
                  onChange={() => (i.kind === "study" ? toggleBlock(i.ref!) : setMark(i.ref!, key, habitDone ? undefined : "done"))}
                />
              )}
              {i.kind === "oneoff" && (
                <button
                  className="btn ghost small"
                  aria-label={`Remove ${i.title}`}
                  onClick={() => update((s) => ({ ...s, oneOffs: s.oneOffs.filter((o) => o.id !== i.ref) }))}
                >
                  ✕
                </button>
              )}
              {i.kind !== "study" && i.kind !== "habit" && i.kind !== "oneoff" && (isNow ? <span className="pill accent">Now</span> : i === nextUp ? <span className="pill">Next</span> : <span className="pill">{KIND_LABEL[i.kind]}</span>)}
            </div>
          );
        })}
        {items.length === 0 && <div className="empty small">{compact ? "Free" : "Nothing scheduled."}</div>}
      </div>

      {notice && (
        <div className="banner accent" role="status">
          {notice}
          {notice.startsWith("This clashes") && (
            <div className="btnrow" style={{ marginTop: 8 }}>
              <button className="btn small primary" disabled={busy} onClick={() => replan("I added a new event; move any study that clashes with it and rebalance the rest.")}>
                {busy ? "Reshuffling…" : "Reshuffle my plan"}
              </button>
              <button className="btn small ghost" onClick={() => setNotice(null)}>Leave it</button>
            </div>
          )}
        </div>
      )}

      {compact ? null : adding ? (
        <div style={{ marginTop: 10 }}>
          <AddEventForm
            day={day}
            onDone={(clashes) => {
              setAdding(false);
              if (clashes > 0) setNotice(`This clashes with ${clashes} study ${clashes === 1 ? "block" : "blocks"}.`);
              else if (clashes === 0 && state.plan) setNotice("Event added. It doesn't clash with your study plan.");
            }}
          />
        </div>
      ) : (
        <button className="btn ghost" style={{ paddingLeft: 0, marginTop: 4 }} onClick={() => setAdding(true)}>
          + Add a one-off event
        </button>
      )}
    </>
  );
}
