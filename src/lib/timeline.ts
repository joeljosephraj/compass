import type { AppState } from "./types";
import { dayKey } from "./dates";
import { eventsForDay, isLecture } from "./store";
import { isPlanned } from "./habits";
import { liturgicalDay } from "./liturgy";

export type TimelineKind = "class" | "event" | "oneoff" | "habit" | "study";

export interface TimelineItem {
  id: string;
  kind: TimelineKind;
  title: string;
  detail?: string;
  start: Date;
  end: Date;
  allDay?: boolean;
  /** habit id, study block id or one-off id, for ticking things off from the timeline */
  ref?: string;
}

function at(day: Date, hhmm: string): Date {
  const [h, m] = hhmm.split(":").map(Number);
  const d = new Date(day);
  d.setHours(h, m, 0, 0);
  return d;
}

/** Everything happening on one day: calendar feeds, classes, one-off events, timed habits and study blocks. */
export function buildTimeline(state: AppState, day: Date): TimelineItem[] {
  const key = dayKey(day);
  const items: TimelineItem[] = [];

  for (const e of eventsForDay(state, day)) {
    items.push({
      id: e.id,
      kind: isLecture(state, e) ? "class" : "event",
      title: e.title,
      detail: e.location,
      start: new Date(e.allDay ? `${e.start.slice(0, 10)}T00:00:00` : e.start),
      end: new Date(e.end),
      allDay: e.allDay,
    });
  }

  for (const o of state.oneOffs.filter((o) => o.date === key)) {
    items.push({ id: `oneoff:${o.id}`, kind: "oneoff", title: o.title, detail: o.location, start: at(day, o.start), end: at(day, o.end), ref: o.id });
  }

  const lit = liturgicalDay(day);
  for (const h of state.habits) {
    if (!h.time || h.kind !== "check") continue;
    // Mass is also planned on holy days of obligation, not just its usual days.
    const planned = isPlanned(h, day) || (h.id === "mass" && lit.massObligation);
    if (!planned) continue;
    const start = at(day, h.time);
    items.push({
      id: `habit:${h.id}:${key}`,
      kind: "habit",
      title: h.id === "mass" && lit.name ? `Mass (${lit.name})` : h.name,
      start,
      end: new Date(start.getTime() + (h.minutes ?? 60) * 60_000),
      ref: h.id,
    });
  }

  for (const b of state.plan?.blocks.filter((b) => b.date === key) ?? []) {
    items.push({
      id: `study:${b.id}`,
      kind: "study",
      title: `${b.moduleCode}: ${b.topic}`,
      detail: b.activity,
      start: at(day, b.start),
      end: at(day, b.end),
      ref: b.id,
    });
  }

  return items.sort((a, b) => Number(Boolean(b.allDay)) - Number(Boolean(a.allDay)) || a.start.getTime() - b.start.getTime());
}

/** Busy times for the planner: everything except study blocks, as compact strings. */
export function busyForPlanner(state: AppState, days: Date[]): { date: string; start: string; end: string; title: string }[] {
  const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  return days.flatMap((d) =>
    buildTimeline(state, d)
      .filter((i) => i.kind !== "study" && !i.allDay)
      .map((i) => ({ date: dayKey(d), start: hhmm(i.start), end: hhmm(i.end), title: `${i.kind}: ${i.title}` })),
  );
}
