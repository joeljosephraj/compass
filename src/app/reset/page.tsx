"use client";

import { useEffect, useRef, useState } from "react";
import "./reset.css";
import { lock, updateData, useUnlocked, useVaultMeta } from "@/lib/reset/vault";
import { RESUME_WINDOW_MS, openPull, type Pull, type ResetData } from "@/lib/reset/data";
import { dayKey, uid } from "@/lib/dates";
import Lock from "./Lock";
import PullFlow from "./PullFlow";
import SlipFlow from "./SlipFlow";
import CheckinView from "./CheckinView";
import Patterns from "./Patterns";
import Plan from "./Plan";
import Settings from "./Settings";

const IDLE_MS = 2 * 60_000;

export type View =
  | { name: "home" }
  | { name: "pull"; pullId: string }
  | { name: "slip"; pullId?: string; tags?: string[] }
  | { name: "checkin" }
  | { name: "patterns" }
  | { name: "plan" }
  | { name: "settings" };

export default function ResetPage() {
  const meta = useVaultMeta();
  const data = useUnlocked();
  const [blurred, setBlurred] = useState(false);

  // Tab title is always "Reset", whatever else the app sets.
  useEffect(() => {
    document.title = "Reset";
  });

  // Lock when leaving the page, switching tabs or apps, or after 2 minutes without a touch.
  // Blur straight away when the window loses focus.
  useEffect(() => {
    let last = Date.now();
    const active = () => {
      last = Date.now();
    };
    const onVis = () => {
      if (document.visibilityState === "hidden") {
        setBlurred(true);
        lock();
      } else setBlurred(!document.hasFocus());
    };
    const onBlur = () => setBlurred(true);
    const onFocus = () => setBlurred(false);
    const timer = setInterval(() => {
      if (Date.now() - last > IDLE_MS) lock();
    }, 5_000);
    const acts = ["pointerdown", "keydown", "touchstart", "scroll", "wheel"] as const;
    acts.forEach((e) => window.addEventListener(e, active, { passive: true }));
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", lock);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(timer);
      acts.forEach((e) => window.removeEventListener(e, active));
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pagehide", lock);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      lock();
    };
  }, []);

  return (
    <div className={blurred ? "reset-root blurred" : "reset-root"}>
      {meta === undefined ? null : data ? <Unlocked data={data} /> : <Lock meta={meta} />}
    </div>
  );
}

function Unlocked({ data }: { data: ResetData }) {
  const [view, setView] = useState<View>(() => resumeView(data));
  const home = () => setView({ name: "home" });
  useEffect(expireStale, []);

  switch (view.name) {
    case "pull":
      return <PullFlow data={data} pullId={view.pullId} setView={setView} />;
    case "slip":
      return <SlipFlow data={data} pullId={view.pullId} initialTags={view.tags} onDone={home} />;
    case "checkin":
      return <CheckinView data={data} onDone={home} />;
    case "patterns":
      return <Patterns data={data} onBack={home} />;
    case "plan":
      return <Plan data={data} onBack={home} />;
    case "settings":
      return <Settings data={data} onBack={home} />;
    default:
      return <Home data={data} setView={setView} />;
  }
}

const lastTouch = (p: Pull) => Date.parse(p.attempts.at(-1)?.at ?? p.at);

/** On unlock, pick up a pull that's still in progress (the page locked during the timer). */
function resumeView(data: ResetData): View {
  const p = openPull(data);
  return p && Date.now() - lastTouch(p) < RESUME_WINDOW_MS ? { name: "pull", pullId: p.id } : { name: "home" };
}

/** A pull left unanswered too long (page closed during the timer) is recorded as unknown, and asked about gently. */
function expireStale() {
  updateData((d) => {
    const stale = (x: Pull) => x.outcome === "pending" && Date.now() - lastTouch(x) >= RESUME_WINDOW_MS;
    if (!d.pulls.some(stale)) return d;
    return {
      ...d,
      pulls: d.pulls.map((x) =>
        stale(x)
          ? { ...x, outcome: "unknown", askLater: x.attempts.length > 0, attempts: x.attempts.map((a) => (a.outcome === "pending" ? { ...a, outcome: "unknown" } : a)) }
          : x,
      ),
    };
  });
}

function daysSinceLastSlip(data: ResetData): number | null {
  const last = data.slips.reduce((m, s) => Math.max(m, Date.parse(s.at)), 0);
  const first = [...data.pulls, ...data.slips].reduce((m, x) => Math.min(m, Date.parse(x.at)), Infinity);
  const since = last || (Number.isFinite(first) ? first : 0);
  if (!since) return null;
  return Math.floor((Date.now() - since) / 86_400_000);
}

function Home({ data, setView }: { data: ResetData; setView: (v: View) => void }) {
  const ask = data.pulls.find((p) => p.askLater);
  const starting = useRef(false);

  function startPull() {
    if (starting.current) return;
    starting.current = true;
    const pull: Pull = { id: uid(), at: new Date().toISOString(), tags: [], attempts: [], outcome: "pending" };
    updateData((d) => ({ ...d, pulls: [...d.pulls, pull] }));
    setView({ name: "pull", pullId: pull.id });
  }

  function answer(p: Pull, outcome: "passed" | "slipped" | "unsure") {
    updateData((d) => ({
      ...d,
      pulls: d.pulls.map((x) => {
        if (x.id !== p.id) return x;
        const attempts = x.attempts.map((a, i) => (i === x.attempts.length - 1 && outcome !== "unsure" ? { ...a, outcome } : a));
        return { ...x, askLater: false, outcome: outcome === "unsure" ? "unknown" : outcome, attempts };
      }),
    }));
    if (outcome === "slipped") setView({ name: "slip", pullId: p.id, tags: p.tags });
  }

  const streak = data.showStreak ? daysSinceLastSlip(data) : null;
  const checkedIn = Boolean(data.checkins[dayKey(new Date())]);

  return (
    <>
      {ask && (
        <div className="rs-note">
          <div>
            Earlier pull,{" "}
            {new Date(ask.at).toLocaleString("en-IE", { weekday: "short", hour: "2-digit", minute: "2-digit" })}. How did it go?
          </div>
          <div className="btnrow" style={{ marginTop: 10, display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button className="btn small" onClick={() => answer(ask, "passed")}>
              It passed
            </button>
            <button className="btn small" onClick={() => answer(ask, "slipped")}>
              I slipped
            </button>
            <button className="btn small ghost" onClick={() => answer(ask, "unsure")}>
              Not sure
            </button>
          </div>
        </div>
      )}
      <button className="rs-big" onClick={startPull}>
        I feel a pull
      </button>
      {streak !== null && <p className="muted small" style={{ textAlign: "center", marginTop: 10 }}>{streak} {streak === 1 ? "day" : "days"} since the last slip</p>}
      <div className="rs-links">
        <button onClick={() => setView({ name: "slip" })}>I slipped</button>
        <button onClick={() => setView({ name: "patterns" })}>Patterns</button>
        <button onClick={() => setView({ name: "plan" })}>My plan</button>
        <button onClick={() => setView({ name: "settings" })}>Settings</button>
        <button onClick={() => setView({ name: "checkin" })}>{checkedIn ? "Check-in ✓" : "Check-in"}</button>
      </div>
    </>
  );
}
