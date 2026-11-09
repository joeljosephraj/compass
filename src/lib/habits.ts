"use client";

import { update } from "./store";
import { addDays, dayKey } from "./dates";
import type { AppState, Habit, HabitMark } from "./types";

export function isPlanned(h: Habit, day: Date): boolean {
  return h.days.length === 0 || h.days.includes(day.getDay());
}

export function markOf(state: AppState, habitId: string, key: string): HabitMark | undefined {
  return state.habitLog[key]?.[habitId];
}

export function isGood(m: HabitMark | undefined) {
  return m === "done" || m === "kept";
}

export function setMark(habitId: string, key: string, mark: HabitMark | undefined) {
  update((s) => {
    const day = { ...(s.habitLog[key] ?? {}) };
    if (mark) day[habitId] = mark;
    else delete day[habitId];
    return { ...s, habitLog: { ...s.habitLog, [key]: day } };
  });
}

export function setNote(habitId: string, key: string, note: string) {
  update((s) => ({ ...s, habitNotes: { ...s.habitNotes, [key]: { ...(s.habitNotes[key] ?? {}), [habitId]: note } } }));
}

/**
 * Consecutive good days ending today (or yesterday, if today isn't marked yet).
 * Days the habit isn't planned don't break the streak.
 */
export function streak(state: AppState, h: Habit, today: Date): number {
  let d = isGood(markOf(state, h.id, dayKey(today))) ? today : addDays(today, -1);
  let n = 0;
  for (let i = 0; i < 1000; i++) {
    const m = markOf(state, h.id, dayKey(d));
    if (isGood(m)) n++;
    else if (isPlanned(h, d) || m) break;
    d = addDays(d, -1);
  }
  return n;
}

/** Best run of good days ever, for the chastity tracker. */
export function bestStreak(state: AppState, h: Habit): number {
  const keys = Object.keys(state.habitLog).filter((k) => state.habitLog[k][h.id]).sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const k of keys) {
    const good = isGood(state.habitLog[k][h.id]);
    const consecutive = prev !== null && dayKey(addDays(new Date(prev + "T12:00:00"), 1)) === k;
    run = good ? (consecutive || run === 0 ? run + 1 : 1) : 0;
    best = Math.max(best, run);
    prev = k;
  }
  return best;
}
