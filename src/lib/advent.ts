"use client";

/**
 * Temporary Advent tab (30 Nov – 24 Dec 2026).
 *
 * Every promise either links to data Compass already keeps (a prayer practice, a habit, tasks,
 * class attendance) or, if nothing fits, is stored in the habit log under an "advent:" id. Nothing
 * lives in a separate Advent-only store, so a tick here shows up everywhere else and vice versa.
 *
 * The tab appears from ADVENT_START and stays until you hide it (button on the tab; it can be
 * brought back from More). To remove it for good, delete src/app/advent, this file,
 * src/components/AdventBanner.tsx and the ADVENT lines in Nav.tsx and More.
 */

import { eventsForDay, isLecture, update } from "./store";
import { addDays, dayKey, fromDayKey } from "./dates";
import { isGood, markOf, setMark } from "./habits";
import { firstSundayOfAdvent } from "./liturgy";
import type { AdventSettings, AppState, CalEvent, Habit, HabitMark, Practice, Task } from "./types";

export const ADVENT_START = "2026-11-30";
export const ADVENT_END = "2026-12-24";

export function inAdventWindow(today: string) {
  return today >= ADVENT_START && today <= ADVENT_END;
}

export function showAdventTab(state: AppState, today: string) {
  return today >= ADVENT_START && !state.advent.hidden;
}

export function adventDays(): string[] {
  const out: string[] = [];
  for (let d = fromDayKey(ADVENT_START); dayKey(d) <= ADVENT_END; d = addDays(d, 1)) out.push(dayKey(d));
  return out;
}

export type Section = "Morning" | "Through the day" | "Evening" | "Private";

type Link =
  | { kind: "own" } // stored in habitLog under advent:<id>
  | { kind: "practice"; match: RegExp; fallbackId: string } // prayer practice in practiceLog
  | { kind: "habit"; match: RegExp; habitId: string } // an existing check habit
  | { kind: "chastity" } // the private chastity tracker
  | { kind: "mustdos-written" }
  | { kind: "mustdos-done" }
  | { kind: "lectures" };

export interface Promise_ {
  id: string;
  label: string;
  section: Section;
  link: Link;
  time?: keyof Pick<AdventSettings, "wakeAt" | "deskCloseAt" | "lightsOutAt">;
}

export const PROMISES: Promise_[] = [
  { id: "wake", label: "Up at set wake time", section: "Morning", link: { kind: "own" }, time: "wakeAt" },
  { id: "prayer", label: "10 min morning prayer", section: "Morning", link: { kind: "practice", match: /morning/i, fallbackId: "morning" } },
  { id: "write-mustdos", label: "Write 3 must-dos", section: "Morning", link: { kind: "mustdos-written" } },
  { id: "lectures", label: "All lectures attended", section: "Through the day", link: { kind: "lectures" } },
  { id: "study", label: "60–90 min study, phone away", section: "Through the day", link: { kind: "habit", match: /study/i, habitId: "study" } },
  { id: "mustdos-done", label: "3 must-dos done", section: "Through the day", link: { kind: "mustdos-done" } },
  { id: "water", label: "Water bottle finished twice", section: "Through the day", link: { kind: "own" } },
  { id: "junk", label: "No junk food", section: "Through the day", link: { kind: "own" } },
  { id: "meals", label: "Meals outside my room", section: "Through the day", link: { kind: "own" } },
  { id: "messages", label: "Replied to messages", section: "Through the day", link: { kind: "own" } },
  { id: "chore", label: "One chore unasked", section: "Through the day", link: { kind: "own" } },
  { id: "family", label: "Real time with family", section: "Through the day", link: { kind: "own" } },
  { id: "desk", label: "Desk closed on time", section: "Evening", link: { kind: "own" }, time: "deskCloseAt" },
  { id: "door", label: "Door open on screens", section: "Evening", link: { kind: "own" } },
  { id: "phone", label: "Phone charging outside room", section: "Evening", link: { kind: "own" } },
  { id: "pure", label: "Stayed pure", section: "Private", link: { kind: "chastity" } },
  { id: "lights", label: "Lights out on time", section: "Evening", link: { kind: "own" }, time: "lightsOutAt" },
];

export const ownId = (p: Promise_) => `advent:${p.id}`;

export function linkedPractice(state: AppState, p: Promise_): Practice | undefined {
  if (p.link.kind !== "practice") return undefined;
  const { match, fallbackId } = p.link;
  return state.practices.find((x) => x.id === fallbackId) ?? state.practices.find((x) => match.test(x.name));
}

export function linkedHabit(state: AppState, p: Promise_): Habit | undefined {
  if (p.link.kind === "chastity") return state.habits.find((h) => h.kind === "chastity");
  if (p.link.kind !== "habit") return undefined;
  const { match, habitId } = p.link;
  return (
    state.habits.find((h) => h.id === habitId && h.kind === "check") ?? state.habits.find((h) => h.kind === "check" && match.test(h.name))
  );
}

export function mustDos(state: AppState, key: string): Task[] {
  return state.tasks.filter((t) => t.mustDo === key);
}

export function lecturesFor(state: AppState, key: string): CalEvent[] {
  return eventsForDay(state, fromDayKey(key)).filter((e) => isLecture(state, e));
}

export interface Status {
  /** null when the promise doesn't apply that day (no lectures). */
  done: boolean | null;
  /** For the private tracker: "struggled" shows differently from not yet marked. */
  mark?: HabitMark;
  detail?: string;
  /** Where else this shows, e.g. "Prayer on Habits". */
  alsoIn?: string;
}

export function statusOf(state: AppState, p: Promise_, key: string): Status {
  switch (p.link.kind) {
    case "own":
      return { done: isGood(markOf(state, ownId(p), key)) };
    case "practice": {
      const pr = linkedPractice(state, p);
      if (!pr) return { done: isGood(markOf(state, ownId(p), key)) };
      return { done: (state.practiceLog[key] ?? []).includes(pr.id), alsoIn: `${pr.name} in Prayer` };
    }
    case "habit":
    case "chastity": {
      const h = linkedHabit(state, p);
      const m = markOf(state, h ? h.id : ownId(p), key);
      return { done: isGood(m), mark: m, alsoIn: h ? `${h.name} on Habits` : undefined };
    }
    case "mustdos-written": {
      const n = mustDos(state, key).length;
      return { done: n >= 3, detail: `${Math.min(n, 3)} of 3 written`, alsoIn: "Tasks" };
    }
    case "mustdos-done": {
      const list = mustDos(state, key);
      const n = list.filter((t) => t.status === "done").length;
      return { done: list.length >= 3 && n === list.length, detail: list.length ? `${n} of ${list.length} done` : "Write them first", alsoIn: "Tasks" };
    }
    case "lectures": {
      const lectures = lecturesFor(state, key);
      if (!lectures.length) return { done: null, detail: "No lectures in your timetable" };
      const att = state.checkins[key]?.attendance ?? {};
      const n = lectures.filter((e) => att[e.id] === "attended").length;
      return { done: n === lectures.length, detail: `${n} of ${lectures.length} attended`, alsoIn: "Evening check-in" };
    }
  }
}

/** Tick or untick a promise that can be ticked directly (must-dos and lectures are ticked through their own lists). */
export function toggle(state: AppState, p: Promise_, key: string) {
  const done = statusOf(state, p, key).done;
  switch (p.link.kind) {
    case "practice": {
      const pr = linkedPractice(state, p);
      if (pr) {
        update((s) => {
          const cur = new Set(s.practiceLog[key] ?? []);
          if (done) cur.delete(pr.id);
          else cur.add(pr.id);
          return { ...s, practiceLog: { ...s.practiceLog, [key]: [...cur] } };
        });
        return;
      }
      return setMark(ownId(p), key, done ? undefined : "done");
    }
    case "habit": {
      const h = linkedHabit(state, p);
      return setMark(h ? h.id : ownId(p), key, done ? undefined : "done");
    }
    case "own":
      return setMark(ownId(p), key, done ? undefined : "done");
    default:
      return;
  }
}

export function setPrivateMark(state: AppState, p: Promise_, key: string, mark: "kept" | "struggled" | undefined) {
  const h = linkedHabit(state, p);
  setMark(h ? h.id : ownId(p), key, mark);
}

export function dayScore(state: AppState, key: string): { done: number; total: number } {
  let done = 0;
  let total = 0;
  for (const p of PROMISES) {
    const s = statusOf(state, p, key);
    if (s.done === null) continue;
    total++;
    if (s.done) done++;
  }
  return { done, total };
}

/** How many Advent candles are lit on a day: one per Sunday of Advent reached so far. */
export function candlesLit(day: Date): number {
  const first = firstSundayOfAdvent(day.getFullYear());
  const days = Math.floor((day.getTime() - first.getTime()) / 86400000);
  if (days < 0) return 0;
  return Math.min(4, Math.floor(days / 7) + 1);
}

export function adventWeekName(day: Date): string {
  return ["", "First week of Advent", "Second week of Advent", "Third week of Advent", "Fourth week of Advent"][candlesLit(day)] ?? "Advent";
}

/** A short line of Advent Scripture for each day, 30 Nov to 24 Dec. */
export const VERSES: { text: string; ref: string }[] = [
  { text: "Stay awake, for you do not know on what day your Lord is coming.", ref: "Matthew 24:42" },
  { text: "Come, let us walk in the light of the Lord.", ref: "Isaiah 2:5" },
  { text: "A shoot shall sprout from the stump of Jesse.", ref: "Isaiah 11:1" },
  { text: "Trust in the Lord for ever, for the Lord is an everlasting rock.", ref: "Isaiah 26:4" },
  { text: "This is the way; walk in it.", ref: "Isaiah 30:21" },
  { text: "The Lord is my light and my salvation; whom shall I fear?", ref: "Psalm 27:1" },
  { text: "Prepare the way of the Lord, make his paths straight.", ref: "Mark 1:3" },
  { text: "Be strong, fear not! Here is your God.", ref: "Isaiah 35:4" },
  { text: "Behold, I am the handmaid of the Lord.", ref: "Luke 1:38" },
  { text: "Those who hope in the Lord will renew their strength.", ref: "Isaiah 40:31" },
  { text: "Come to me, all who labour and are burdened, and I will give you rest.", ref: "Matthew 11:28" },
  { text: "I am the Lord your God, who teaches you what is good for you.", ref: "Isaiah 48:17" },
  { text: "Repent, for the kingdom of heaven is at hand.", ref: "Matthew 3:2" },
  { text: "Rejoice in the Lord always. The Lord is near.", ref: "Philippians 4:4–5" },
  { text: "Comfort, comfort my people, says your God.", ref: "Isaiah 40:1" },
  { text: "Let the earth open and salvation bud forth.", ref: "Isaiah 45:8" },
  { text: "Make me know your ways, O Lord; teach me your paths.", ref: "Psalm 25:4" },
  { text: "The people who walked in darkness have seen a great light.", ref: "Isaiah 9:2" },
  { text: "You shall call his name Jesus, for he will save his people from their sins.", ref: "Matthew 1:21" },
  { text: "Blessed is she who believed.", ref: "Luke 1:45" },
  { text: "The virgin shall conceive and bear a son, and his name shall be Emmanuel.", ref: "Isaiah 7:14" },
  { text: "Lift up your heads, O gates, that the King of glory may come in.", ref: "Psalm 24:7" },
  { text: "My soul magnifies the Lord, and my spirit rejoices in God my Saviour.", ref: "Luke 1:46–47" },
  { text: "The dawn from on high shall break upon us.", ref: "Luke 1:78" },
  { text: "Amen. Come, Lord Jesus!", ref: "Revelation 22:20" },
];
