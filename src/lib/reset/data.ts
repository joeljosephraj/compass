// Data and logic for the Reset page. Wording stays neutral throughout (see the page's spec).

export interface Tag {
  id: string;
  label: string;
  /** What to do next, matched to this tag. "{reward}" is replaced with your chosen reward. */
  redirect: string;
  /** Counts as catching it early (the "bored / daydreaming" stage) on Patterns. */
  early?: boolean;
}

export interface Action {
  id: string;
  /** A simple physical step. */
  text: string;
  /** Tags this step suits. Empty means it suits anything. */
  tags: string[];
  /** A stronger step, offered first when "Still struggling". */
  strong?: boolean;
}

export type AttemptOutcome = "pending" | "passed" | "struggling" | "slipped" | "unknown";
export type PullOutcome = "pending" | "passed" | "slipped" | "unknown";

export interface Attempt {
  actionId: string;
  at: string; // ISO, when the timer started
  outcome: AttemptOutcome;
}

export interface Pull {
  id: string;
  at: string; // ISO
  tags: string[];
  attempts: Attempt[];
  outcome: PullOutcome;
  notes?: string;
  /** Left unanswered: ask "how did it go?" next time. */
  askLater?: boolean;
}

export interface Slip {
  id: string;
  at: string;
  tags: string[];
  firstMoment?: string;
  pullId?: string;
}

export interface CheckIn {
  mood: string;
  daydream: "yes" | "little" | "no";
  prayed: boolean;
}

export interface Verse {
  ref: string;
  text: string;
}

export interface ResetData {
  tags: Tag[];
  actions: Action[];
  prayers: string[];
  contrition: string;
  why: string;
  reward: string;
  verses: Verse[];
  confessionLink: string;
  showStreak: boolean;
  pulls: Pull[];
  slips: Slip[];
  checkins: Record<string, CheckIn>;
}

export const MOODS = ["calm", "busy", "stressful", "lonely", "bored", "good", "rough"];

export const DEFAULT_DATA = (): ResetData => ({
  tags: [
    { id: "bored", label: "Bored", redirect: "Do something that engages you: walk, call someone, switch tasks.", early: true },
    { id: "daydream", label: "Daydreaming", redirect: "Name what's underneath it and give it to God: \"Lord, I'm bored / lonely / tired. I give you this.\"", early: true },
    { id: "tired", label: "Tired", redirect: "Go to sleep now. Phone charges outside your room." },
    { id: "stressed", label: "Stressed", redirect: "Walk for 5 minutes and breathe slowly." },
    { id: "lonely", label: "Lonely", redirect: "Reach out to a friend, or go somewhere with people around." },
    { id: "angry", label: "Angry / frustrated", redirect: "Walk for 5 minutes and breathe slowly." },
    { id: "reward", label: "Just succeeded / want a reward", redirect: "Celebrate in a good way: {reward}." },
    { id: "defeated", label: "Feeling defeated", redirect: "One small win now: drink water, tidy one thing, pray one Hail Mary." },
    { id: "scrolling", label: "Scrolling / watching something", redirect: "Close the app and put the phone face down across the room." },
    { id: "late", label: "Late night", redirect: "Phone out of the room, lights off." },
    { id: "bed", label: "In bed / in my room", redirect: "Phone out of the room, lights off." },
  ],
  actions: [
    { id: "leave", text: "Stand up and leave the room.", tags: [], strong: true },
    { id: "phone", text: "Put your phone in another room.", tags: ["late", "bed", "scrolling", "tired"], strong: true },
    { id: "outside", text: "Go outside for 2 minutes.", tags: [], strong: true },
    { id: "public", text: "Go somewhere with people around.", tags: ["lonely", "defeated", "bored"], strong: true },
    { id: "water", text: "Splash cold water on your face.", tags: ["tired", "daydream"] },
    { id: "move", text: "Do 20 squats or push-ups.", tags: ["angry", "stressed", "bored", "reward"] },
    { id: "lights", text: "Turn the lights on and sit up at a desk.", tags: ["late", "bed", "daydream"] },
    { id: "standup", text: "Put the phone down and stand up.", tags: ["scrolling", "bored"] },
  ],
  prayers: [
    "Jesus, I trust in you.",
    "Lord, I give you this desire.",
    "St. Michael the Archangel, defend us in battle. Be our protection against the wickedness and snares of the devil. May God rebuke him, we humbly pray; and do thou, O Prince of the heavenly host, by the power of God, cast into hell Satan and all the evil spirits who prowl about the world seeking the ruin of souls. Amen.",
    "Holy Mary, Mother of God, pray for me.",
  ],
  contrition:
    "O my God, I am sorry with all my heart for having offended you, who are all good and deserving of all my love. With the help of your grace I will try to do better and to avoid whatever leads me away from you. Amen.",
  why: "",
  reward: "something you enjoy, shared with someone",
  verses: [
    { ref: "1 Corinthians 10:13", text: "God is faithful. He will not let you be tested beyond your strength, but with the test he will also provide the way out, so that you can endure it." },
    { ref: "2 Corinthians 12:9", text: "My grace is sufficient for you, for power is made perfect in weakness." },
    { ref: "Philippians 4:13", text: "I can do all things in him who strengthens me." },
    { ref: "Psalm 46:10", text: "Be still, and know that I am God." },
  ],
  confessionLink: "",
  showStreak: false,
  pulls: [],
  slips: [],
  checkins: {},
});

/** How long a timer can sit unanswered before we treat the outcome as unknown. */
export const RESUME_WINDOW_MS = 30 * 60_000;
export const TIMER_MS = 5 * 60_000;
/** Resolved tries needed before an action's own record is shown or trusted. */
const MIN_EVIDENCE = 3;
const SHOW_EVIDENCE = 4;

const resolved = (o: AttemptOutcome) => o === "passed" || o === "struggling" || o === "slipped";

/** Times shown and times passed for one action, counting only pulls that carried one of `tags` (or all pulls when none). */
export function actionRecord(data: ResetData, actionId: string, tags: string[]): { shown: number; passed: number } {
  let shown = 0;
  let passed = 0;
  for (const p of data.pulls) {
    if (tags.length && !p.tags.some((t) => tags.includes(t))) continue;
    for (const a of p.attempts) {
      if (a.actionId !== actionId || !resolved(a.outcome)) continue;
      shown++;
      if (a.outcome === "passed") passed++;
    }
  }
  return { shown, passed };
}

/**
 * Actions for these tags, best first. An action with enough of your own history is ranked by how often it
 * worked; one without enough yet sits in the middle, so new options get tried in rotation (least recently
 * shown first) and anything that keeps failing drops below them.
 */
export function rankActions(data: ResetData, tags: string[], opts: { exclude?: string[]; preferStrong?: boolean } = {}): Action[] {
  const exclude = new Set(opts.exclude ?? []);
  const actions = data.actions.filter((a) => a.text.trim());
  const matches = (a: Action) => a.tags.length === 0 || a.tags.some((t) => tags.includes(t));
  let pool = actions.filter((a) => matches(a) && !exclude.has(a.id));
  if (pool.length === 0) pool = actions.filter((a) => !exclude.has(a.id));
  if (pool.length === 0) pool = actions;

  const lastShown = new Map<string, number>();
  for (const p of data.pulls) for (const a of p.attempts) lastShown.set(a.actionId, Math.max(lastShown.get(a.actionId) ?? 0, Date.parse(a.at)));

  const score = (a: Action) => {
    const r = actionRecord(data, a.id, tags);
    let s = r.shown >= MIN_EVIDENCE ? (r.passed + 1) / (r.shown + 2) : 0.5;
    if (tags.length && a.tags.some((t) => tags.includes(t))) s += 0.05;
    if (opts.preferStrong && a.strong) s += 0.5;
    return s;
  };
  return [...pool].sort((a, b) => score(b) - score(a) || (lastShown.get(a.id) ?? 0) - (lastShown.get(b.id) ?? 0));
}

/** "This worked 8 of 10 times for you", once there's enough of your own history. */
export function evidenceLine(data: ResetData, actionId: string, tags: string[]): string | null {
  const r = actionRecord(data, actionId, tags);
  if (r.shown < SHOW_EVIDENCE) return null;
  return `This worked ${r.passed} of ${r.shown} times for you.`;
}

/** Redirects for the chosen tags, without repeats. */
export function redirectsFor(data: ResetData, tags: string[]): string[] {
  const out: string[] = [];
  for (const id of tags) {
    const t = data.tags.find((x) => x.id === id);
    const text = t?.redirect.trim().replace("{reward}", data.reward.trim() || "something good");
    if (text && !out.includes(text)) out.push(text);
  }
  return out.slice(0, 2);
}

export function pick<T>(list: T[], seed: number): T | undefined {
  return list.length ? list[Math.abs(seed) % list.length] : undefined;
}

/** Any pull still waiting on an answer. */
export function openPull(data: ResetData): Pull | undefined {
  return data.pulls.find((p) => p.outcome === "pending");
}

export function csvExport(data: ResetData): string {
  const label = (ids: string[]) => ids.map((id) => data.tags.find((t) => t.id === id)?.label ?? id).join("; ");
  const action = (id: string) => data.actions.find((a) => a.id === id)?.text ?? id;
  const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const rows = [["type", "timestamp", "tags", "actions_shown", "outcome", "note"].join(",")];
  for (const p of data.pulls) rows.push(["pull", p.at, q(label(p.tags)), q(p.attempts.map((a) => action(a.actionId)).join(" | ")), p.outcome, q(p.notes ?? "")].join(","));
  for (const s of data.slips) rows.push(["slip", s.at, q(label(s.tags)), "", "", q(s.firstMoment ?? "")].join(","));
  for (const [day, c] of Object.entries(data.checkins)) rows.push(["checkin", day, "", "", "", q(`mood=${c.mood}; daydreaming=${c.daydream}; prayed=${c.prayed ? "yes" : "no"}`)].join(","));
  return rows.join("\n");
}
