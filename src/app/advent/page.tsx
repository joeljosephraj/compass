"use client";

import Link from "next/link";
import { useState } from "react";
import "./advent.css";
import { update, useAppState, useHydrated, useNow } from "@/lib/store";
import { addDays, dayKey, fmtDay, fmtTime, fromDayKey, logicalDay, uid } from "@/lib/dates";
import { liturgicalDay } from "@/lib/liturgy";
import { isOpen, setTaskStatus } from "@/lib/tasks";
import { setAttendance } from "@/lib/attendance";
import {
  ADVENT_END,
  ADVENT_START,
  PROMISES,
  VERSES,
  adventDays,
  adventWeekName,
  candlesLit,
  dayScore,
  lecturesFor,
  mustDos,
  setPrivateMark,
  statusOf,
  toggle,
  type Promise_,
  type Section,
} from "@/lib/advent";
import type { AdventSettings, AppState } from "@/lib/types";

const CANDLE_COLOURS = ["violet", "violet", "rose", "violet"] as const;

function Wreath({ lit }: { lit: number }) {
  // Candles left to right in the order they're lit: 1st, 2nd, 3rd (rose, Gaudete), 4th.
  const xs = [58, 98, 142, 182];
  return (
    <svg className="wreath" viewBox="0 0 240 120" role="img" aria-label={`Advent wreath with ${lit} of 4 candles lit`}>
      <ellipse cx="120" cy="96" rx="104" ry="18" className="wreath-ring" />
      {Array.from({ length: 22 }, (_, i) => {
        const a = (i / 22) * Math.PI * 2;
        return <ellipse key={i} cx={120 + Math.cos(a) * 98} cy={96 + Math.sin(a) * 15} rx="13" ry="6" transform={`rotate(${(a * 180) / Math.PI + 90} ${120 + Math.cos(a) * 98} ${96 + Math.sin(a) * 15})`} className={i % 2 ? "leaf" : "leaf dark"} />;
      })}
      {xs.map((x, i) => {
        const on = i < lit;
        const h = 52 - i * 3;
        return (
          <g key={i}>
            {on && <circle cx={x} cy={96 - h - 12} r="14" className="glow" />}
            <rect x={x - 8} y={96 - h} width="16" height={h} rx="3" className={`candle ${CANDLE_COLOURS[i]}`} />
            <line x1={x} y1={96 - h} x2={x} y2={96 - h - 5} className="wick" />
            {on && <path d={`M${x} ${96 - h - 18} C ${x + 6} ${96 - h - 10}, ${x + 4} ${96 - h - 4}, ${x} ${96 - h - 4} C ${x - 4} ${96 - h - 4}, ${x - 6} ${96 - h - 10}, ${x} ${96 - h - 18} Z`} className="flame" />}
          </g>
        );
      })}
      {[[30, 70], [210, 74], [120, 98]].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="4" className="berry" />
      ))}
    </svg>
  );
}

/** One small candle per day until Christmas Eve. The flame grows with how many promises you kept. */
function DayCandles({ state, selected, today, onPick }: { state: AppState; selected: string; today: string; onPick: (k: string) => void }) {
  return (
    <div className="daycandles" role="group" aria-label="Your days of Advent">
      {adventDays().map((k) => {
        const { done, total } = dayScore(state, k);
        const f = total ? done / total : 0;
        const future = k > today;
        const d = fromDayKey(k);
        return (
          <button
            key={k}
            type="button"
            className={`daycandle${k === selected ? " sel" : ""}${d.getDay() === 0 ? " sunday" : ""}`}
            disabled={future}
            aria-pressed={k === selected}
            aria-label={`${fmtDay(d)}: ${done} of ${total}`}
            onClick={() => onPick(k)}
          >
            <span className="flamebox">{!future && f > 0 && <span className="mini-flame" style={{ transform: `scale(${0.45 + f * 0.55})`, opacity: 0.45 + f * 0.55 }} />}</span>
            <span className="wax" />
            <span className="dnum">{d.getDate()}</span>
          </button>
        );
      })}
    </div>
  );
}

function MustDoEditor({ state, dayK }: { state: AppState; dayK: string }) {
  const [title, setTitle] = useState("");
  const list = mustDos(state, dayK);
  const pickable = state.tasks.filter((t) => isOpen(t) && t.mustDo !== dayK);
  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const ts = new Date().toISOString();
    update((s) => ({
      ...s,
      tasks: [...s.tasks, { id: uid(), title: title.trim(), due: dayK, important: true, mustDo: dayK, status: "todo", source: "me", createdAt: ts, updatedAt: ts }],
    }));
    setTitle("");
  };
  const setMust = (id: string, v: string | undefined) =>
    update((s) => ({ ...s, tasks: s.tasks.map((t) => (t.id === id ? { ...t, mustDo: v, important: v ? true : t.important, updatedAt: new Date().toISOString() } : t)) }));

  return (
    <div className="sublist">
      {list.map((t, i) => (
        <div className={`subrow${t.status === "done" ? " done" : ""}`} key={t.id}>
          <input type="checkbox" className="check" aria-label={`Must-do ${i + 1} done`} checked={t.status === "done"} onChange={() => setTaskStatus(t.id, t.status === "done" ? "todo" : "done")} />
          <span className="grow title">{t.title}</span>
          <button type="button" className="btn ghost small" aria-label={`Take ${t.title} off today's must-dos`} onClick={() => setMust(t.id, undefined)}>
            ×
          </button>
        </div>
      ))}
      {list.length < 3 && (
        <>
          <form className="inline-add" onSubmit={add}>
            <input type="text" placeholder={`Must-do ${list.length + 1}`} value={title} onChange={(e) => setTitle(e.target.value)} aria-label="New must-do" />
            <button className="btn small" type="submit">Add</button>
          </form>
          {pickable.length > 0 && (
            <select aria-label="Pick from your tasks" value="" onChange={(e) => e.target.value && setMust(e.target.value, dayK)} className="pick">
              <option value="">…or pick one from Tasks</option>
              {pickable.map((t) => (
                <option key={t.id} value={t.id}>{t.title}</option>
              ))}
            </select>
          )}
        </>
      )}
      <p className="small muted">Must-dos are saved as starred tasks, so they show in Tasks and on Today too.</p>
    </div>
  );
}

function LectureList({ state, dayK, now }: { state: AppState; dayK: string; now: Date }) {
  const lectures = lecturesFor(state, dayK);
  if (!lectures.length)
    return (
      <div className="sublist">
        <p className="small muted">
          No lectures found for this day. Add your timetable in <Link href="/settings">Setup</Link> and they&apos;ll show here.
        </p>
      </div>
    );
  const att = state.checkins[dayK]?.attendance ?? {};
  return (
    <div className="sublist">
      {lectures.map((e) => {
        const started = new Date(e.start) <= now;
        const m = att[e.id];
        return (
          <div className="subrow" key={e.id}>
            <span className="grow">
              <span className="title">{e.title}</span>
              <span className="meta"> · {fmtTime(e.start)}</span>
            </span>
            {started ? (
              <span className="seg" role="group" aria-label={`Attendance for ${e.title}`}>
                <button type="button" className={m === "attended" ? "on-good" : ""} aria-pressed={m === "attended"} onClick={() => setAttendance(dayK, e, m === "attended" ? undefined : "attended")}>
                  Went
                </button>
                <button type="button" className={m === "missed" ? "on-bad" : ""} aria-pressed={m === "missed"} onClick={() => setAttendance(dayK, e, m === "missed" ? undefined : "missed")}>
                  Missed
                </button>
              </span>
            ) : (
              <span className="small muted">Later</span>
            )}
          </div>
        );
      })}
      <p className="small muted">Saved to your evening check-in. Missed classes go on the catch-up list.</p>
    </div>
  );
}

function PromiseRow({ state, p, dayK, now }: { state: AppState; p: Promise_; dayK: string; now: Date }) {
  const st = statusOf(state, p, dayK);
  const derived = p.link.kind === "mustdos-written" || p.link.kind === "mustdos-done" || p.link.kind === "lectures";
  const [open, setOpen] = useState(p.link.kind === "mustdos-written" && !st.done);
  const time = p.time ? state.advent[p.time] : undefined;
  const meta = [st.detail, time ? `Set for ${time}` : p.time ? "Set your time below" : undefined, st.alsoIn ? `Also ticks ${st.alsoIn}` : undefined]
    .filter(Boolean)
    .join(" · ");
  const expandable = p.link.kind === "mustdos-written" || p.link.kind === "lectures";

  return (
    <div className={`row promise${st.done ? " done" : ""}${st.done === null ? " na" : ""}`}>
      <div className="promise-top">
        <input
          type="checkbox"
          className="check"
          aria-label={p.label}
          checked={Boolean(st.done)}
          disabled={derived}
          onChange={() => toggle(state, p, dayK)}
          title={derived ? "Ticks itself from the list below" : undefined}
        />
        <div className="grow">
          <div className="title">{p.label}</div>
          {meta && <div className="meta">{meta}</div>}
        </div>
        {expandable && (
          <button type="button" className="btn ghost small" aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? "Close" : p.link.kind === "lectures" ? "Mark" : "Write"}
          </button>
        )}
      </div>
      {open && p.link.kind === "mustdos-written" && <MustDoEditor state={state} dayK={dayK} />}
      {open && p.link.kind === "lectures" && <LectureList state={state} dayK={dayK} now={now} />}
    </div>
  );
}

function PrivateCard({ state, p, dayK }: { state: AppState; p: Promise_; dayK: string }) {
  const [shown, setShown] = useState(false);
  const st = statusOf(state, p, dayK);
  return (
    <div className="card private">
      <div className="header-row" style={{ alignItems: "center" }}>
        <div>
          <div style={{ fontWeight: 600 }}>{shown ? p.label : "Private promise"}</div>
          <div className="small muted">Kept with your private tracker on Habits. Only stored on this device.</div>
        </div>
        <button type="button" className="btn ghost small" onClick={() => setShown(!shown)} aria-expanded={shown}>
          {shown ? "Hide" : "Show"}
        </button>
      </div>
      {shown && (
        <>
          <div className="seg wrap" style={{ marginTop: 12 }} role="group" aria-label={p.label}>
            <button type="button" aria-pressed={st.mark === "kept"} className={st.mark === "kept" ? "on-good" : ""} onClick={() => setPrivateMark(state, p, dayK, st.mark === "kept" ? undefined : "kept")}>
              Kept
            </button>
            <button type="button" aria-pressed={st.mark === "struggled"} className={st.mark === "struggled" ? "on-muted" : ""} onClick={() => setPrivateMark(state, p, dayK, st.mark === "struggled" ? undefined : "struggled")}>
              Struggled
            </button>
          </div>
          {st.mark === "struggled" && (
            <p className="small" style={{ marginTop: 10 }}>
              Advent is for exactly this: making room for the One who comes to save. Get up, bring it to Confession, and keep watch tomorrow.
            </p>
          )}
        </>
      )}
    </div>
  );
}

function Times({ state }: { state: AppState }) {
  const set = (k: keyof AdventSettings, v: string) => update((s) => ({ ...s, advent: { ...s.advent, [k]: v || undefined } }));
  const fields: [keyof AdventSettings, string][] = [
    ["wakeAt", "Wake up"],
    ["deskCloseAt", "Desk closed"],
    ["lightsOutAt", "Lights out"],
  ];
  return (
    <div className="card times">
      {fields.map(([k, label]) => (
        <label className="field" key={k}>
          {label}
          <input type="time" value={(state.advent[k] as string | undefined) ?? ""} onChange={(e) => set(k, e.target.value)} />
        </label>
      ))}
    </div>
  );
}

const SECTIONS: Section[] = ["Morning", "Through the day", "Evening"];

export default function Advent() {
  const state = useAppState();
  const hydrated = useHydrated();
  const now = useNow();
  const [picked, setPicked] = useState<string | null>(null);
  if (!hydrated || !now) return null;

  const today = dayKey(logicalDay(now));
  const latest = today < ADVENT_START ? ADVENT_START : today > ADVENT_END ? ADVENT_END : today;
  const sel = picked && picked >= ADVENT_START && picked <= latest ? picked : latest;
  const day = fromDayKey(sel);
  const idx = adventDays().indexOf(sel);
  const verse = VERSES[idx] ?? VERSES[0];
  const lit = candlesLit(day);
  const litName = liturgicalDay(day).name;
  const { done, total } = dayScore(state, sel);
  const isToday = sel === today;
  const over = today > ADVENT_END;
  const priv = PROMISES.find((p) => p.section === "Private");

  return (
    <div className="advent">
      <header className="advent-hero">
        <div className="stars" aria-hidden="true" />
        <Wreath lit={lit} />
        <p className="eyebrow">{adventWeekName(day)}{litName ? ` · ${litName}` : ""}</p>
        <h1>Prepare the way</h1>
        <blockquote>
          &ldquo;{verse.text}&rdquo; <cite>{verse.ref}</cite>
        </blockquote>
      </header>

      <DayCandles state={state} selected={sel} today={today} onPick={setPicked} />

      <div className="advent-day">
        <button className="btn ghost" aria-label="Previous day" disabled={sel <= ADVENT_START} onClick={() => setPicked(dayKey(addDays(day, -1)))}>‹</button>
        <div style={{ textAlign: "center", flex: 1 }}>
          <div style={{ fontWeight: 600 }}>{isToday ? "Today" : fmtDay(day)}</div>
          <div className="small muted">
            Day {idx + 1} of {adventDays().length} · {done} of {total} kept
          </div>
        </div>
        <button className="btn ghost" aria-label="Next day" disabled={sel >= latest} onClick={() => setPicked(dayKey(addDays(day, 1)))}>›</button>
      </div>
      <div className="progress" aria-hidden="true">
        <span style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
      </div>

      {over && <div className="banner accent">Advent is complete. Happy Christmas! Look back over each day above. The tab stays here until you hide it.</div>}

      {SECTIONS.map((sec) => (
        <section key={sec}>
          <h2>{sec}</h2>
          <div className="list">
            {PROMISES.filter((p) => p.section === sec).map((p) => (
              <PromiseRow key={`${p.id}:${sel}`} state={state} p={p} dayK={sel} now={now} />
            ))}
          </div>
        </section>
      ))}

      {priv && (
        <section>
          <h2>Private</h2>
          <PrivateCard key={sel} state={state} p={priv} dayK={sel} />
        </section>
      )}

      <h2>Your set times</h2>
      <Times state={state} />

      <div className="advent-foot">
        <p className="small muted">Your promises run from 30 November to Christmas Eve, and the tab stays until you hide it. Ticks here are saved in Habits, Tasks and your check-in, so nothing is lost if you hide it.</p>
        <button className="btn small" onClick={() => update((s) => ({ ...s, advent: { ...s.advent, hidden: !s.advent.hidden } }))}>
          {state.advent.hidden ? "Show Advent in the tab bar" : "Hide Advent from the tab bar"}
        </button>
      </div>
    </div>
  );
}
