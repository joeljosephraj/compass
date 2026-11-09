"use client";

import { useState } from "react";
import { update, useAppState } from "@/lib/store";
import { dayKey, fmtTime, uid } from "@/lib/dates";
import { buildTimeline, type TimelineItem } from "@/lib/timeline";
import { isGood, markOf, setMark } from "@/lib/habits";

const KIND_LABEL: Record<TimelineItem["kind"], string> = {
  class: "Class",
  event: "Event",
  oneoff: "Event",
  habit: "Habit",
};

export function AddEventForm({ day, onDone }: { day: Date; onDone: () => void }) {
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(dayKey(day));
  const [start, setStart] = useState("12:00");
  const [end, setEnd] = useState("13:00");
  const [location, setLocation] = useState("");

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || end <= start) return;
    update((s) => ({ ...s, oneOffs: [...s.oneOffs, { id: uid(), title: title.trim(), date, start, end, location: location.trim() || undefined }] }));
    onDone();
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
        <button type="button" className="btn ghost small" onClick={() => onDone()}>Cancel</button>
      </div>
    </form>
  );
}

/** The day's combined schedule: classes, events, one-off events and habits with a time (tickable). */
export default function Timeline({ day, now, compact = false }: { day: Date; now: Date; compact?: boolean }) {
  const state = useAppState();
  const [adding, setAdding] = useState(false);
  const key = dayKey(day);
  const items = buildTimeline(state, day).filter((i) => !(i.kind === "habit" && state.habits.find((h) => h.id === i.ref)?.hideOnToday));
  const nextUp = items.find((i) => !i.allDay && i.end > now);

  return (
    <>
      <div className="list">
        {items.map((i) => {
          const past = !i.allDay && i.end < now;
          const isNow = !i.allDay && i.start <= now && i.end > now;
          const habitDone = i.kind === "habit" && i.ref ? isGood(markOf(state, i.ref, key)) : false;
          const done = habitDone;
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
              {i.kind === "habit" && (
                <input
                  type="checkbox"
                  className="check"
                  aria-label={`Done: ${i.title}`}
                  checked={done}
                  onChange={() => setMark(i.ref!, key, habitDone ? undefined : "done")}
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
              {i.kind !== "habit" && i.kind !== "oneoff" && (isNow ? <span className="pill accent">Now</span> : i === nextUp ? <span className="pill">Next</span> : <span className="pill">{KIND_LABEL[i.kind]}</span>)}
            </div>
          );
        })}
        {items.length === 0 && <div className="empty small">{compact ? "Free" : "Nothing scheduled."}</div>}
      </div>

      {compact ? null : adding ? (
        <div style={{ marginTop: 10 }}>
          <AddEventForm
            day={day}
            onDone={() => setAdding(false)}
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
