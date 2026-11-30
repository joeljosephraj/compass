"use client";

import { update } from "./store";
import type { CalEvent, CheckIn } from "./types";

/** A check-in counts once it's been finished, not while it only holds attendance marked elsewhere. */
export function isCheckedIn(c: CheckIn | undefined): boolean {
  return Boolean(c?.savedAt);
}

/**
 * Mark one class as attended or missed for a day, in the same record the evening check-in uses.
 * Missed classes go on the catch-up list, and un-marking a miss takes it off again.
 */
export function setAttendance(key: string, ev: CalEvent, mark: "attended" | "missed" | undefined) {
  update((s) => {
    const cur: CheckIn = s.checkins[key] ?? { date: key, attendance: {}, wentWell: "", fellShort: "", tomorrow: "", savedAt: "" };
    const attendance = { ...cur.attendance };
    if (mark) attendance[ev.id] = mark;
    else delete attendance[ev.id];
    const cuId = `cu:${ev.id}`;
    let catchUp = s.catchUp;
    if (mark === "missed" && !catchUp.some((c) => c.id === cuId)) {
      catchUp = [...catchUp, { id: cuId, title: ev.title, date: key, done: false }];
    } else if (mark !== "missed") {
      catchUp = catchUp.filter((c) => !(c.id === cuId && c.date === key));
    }
    return { ...s, catchUp, checkins: { ...s.checkins, [key]: { ...cur, attendance } } };
  });
}
