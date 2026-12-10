"use client";

import { useEffect, useState } from "react";
import { updateData } from "@/lib/reset/vault";
import { TIMER_MS, evidenceLine, pick, rankActions, redirectsFor, type Attempt, type Pull, type ResetData } from "@/lib/reset/data";
import type { View } from "./page";

function setPull(id: string, fn: (p: Pull) => Pull) {
  updateData((d) => ({ ...d, pulls: d.pulls.map((p) => (p.id === id ? fn(p) : p)) }));
}

/** The core flow: tags, then one action card with a 5-minute timer, then "How did it go?". No delays anywhere. */
export default function PullFlow({ data, pullId, setView }: { data: ResetData; pullId: string; setView: (v: View) => void }) {
  const pull = data.pulls.find((p) => p.id === pullId);
  const [won, setWon] = useState(false);

  if (won) return <Win onDone={() => setView({ name: "home" })} />;
  if (!pull) return null;
  if (pull.attempts.length === 0) return <TagStep data={data} pull={pull} onCancel={() => setView({ name: "home" })} />;
  return (
    <CardStep
      data={data}
      pull={pull}
      onPassed={() => setWon(true)}
      onSlipped={() => setView({ name: "slip", pullId: pull.id, tags: pull.tags })}
    />
  );
}

function TagStep({ data, pull, onCancel }: { data: ResetData; pull: Pull; onCancel: () => void }) {
  const [sel, setSel] = useState<string[]>([]);

  function go(tags: string[]) {
    const first = rankActions(data, tags)[0];
    const attempt: Attempt = { actionId: first?.id ?? "", at: new Date().toISOString(), outcome: "pending" };
    setPull(pull.id, (p) => ({ ...p, tags, attempts: [attempt] }));
  }

  function cancel() {
    updateData((d) => ({ ...d, pulls: d.pulls.filter((p) => p.id !== pull.id) }));
    onCancel();
  }

  return (
    <>
      <button className="rs-back" onClick={cancel}>
        ‹ Back
      </button>
      <h1>What&apos;s going on?</h1>
      <div className="rs-tags">
        {data.tags.map((t) => {
          const on = sel.includes(t.id);
          return (
            <button key={t.id} className={on ? "rs-tag on" : "rs-tag"} aria-pressed={on} onClick={() => setSel(on ? sel.filter((x) => x !== t.id) : [...sel, t.id])}>
              {t.label}
            </button>
          );
        })}
      </div>
      <div className="rs-actions">
        <button className="btn" onClick={() => go([])}>
          Skip
        </button>
        <button className="btn primary" onClick={() => go(sel)}>
          Go
        </button>
      </div>
    </>
  );
}

function useTick(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

function CardStep({ data, pull, onPassed, onSlipped }: { data: ResetData; pull: Pull; onPassed: () => void; onSlipped: () => void }) {
  const now = useTick();
  const [skipped, setSkipped] = useState<string[]>([]);
  const current = pull.attempts[pull.attempts.length - 1];
  const action = data.actions.find((a) => a.id === current.actionId);
  const seed = Math.floor(Date.parse(current.at) / 1000);
  const prayer = pick(data.prayers.filter((x) => x.trim()), seed);
  const verse = pick(data.verses.filter((v) => v.text.trim()), Math.floor(seed / 7));
  const redirects = redirectsFor(data, pull.tags);
  const evidence = action ? evidenceLine(data, action.id, pull.tags) : null;
  const left = Math.max(0, TIMER_MS - (now - Date.parse(current.at)));
  const [early, setEarly] = useState(false);
  const asking = left === 0 || early;

  const tried = pull.attempts.map((a) => a.actionId);

  function different() {
    const next = rankActions(data, pull.tags, { exclude: [...tried, ...skipped] })[0];
    if (!next) return;
    setSkipped([...skipped, current.actionId]);
    setPull(pull.id, (p) => ({ ...p, attempts: [...p.attempts.slice(0, -1), { actionId: next.id, at: new Date().toISOString(), outcome: "pending" }] }));
  }

  function finish(outcome: "passed" | "struggling" | "slipped") {
    setEarly(false);
    if (outcome === "struggling") {
      const next = rankActions(data, pull.tags, { exclude: [...tried, ...skipped], preferStrong: true })[0];
      setPull(pull.id, (p) => ({
        ...p,
        attempts: [...p.attempts.slice(0, -1), { ...current, outcome: "struggling" }, { actionId: next?.id ?? current.actionId, at: new Date().toISOString(), outcome: "pending" }],
      }));
      return;
    }
    setPull(pull.id, (p) => ({ ...p, outcome, attempts: [...p.attempts.slice(0, -1), { ...current, outcome }] }));
    if (outcome === "passed") onPassed();
    else onSlipped();
  }

  const mm = Math.floor(left / 60_000);
  const ss = String(Math.floor((left % 60_000) / 1000)).padStart(2, "0");

  return (
    <>
      <div className="rs-card">
        {data.why.trim() && <div className="rs-why">{data.why}</div>}
        <div>
          <div className="rs-label">Right now</div>
          <div className="rs-step">{action?.text ?? "Stand up and leave the room."}</div>
          {evidence && <div className="rs-evidence">{evidence}</div>}
        </div>
        {prayer && (
          <div>
            <div className="rs-label">Pray</div>
            <div className="rs-prayer">{prayer}</div>
          </div>
        )}
        {redirects.length > 0 && (
          <div>
            <div className="rs-label">Then</div>
            {redirects.map((r) => (
              <div key={r} style={{ marginTop: 4 }}>{r}</div>
            ))}
          </div>
        )}
        {verse && (
          <div className="rs-verse">
            {verse.text} <span style={{ whiteSpace: "nowrap" }}>({verse.ref})</span>
          </div>
        )}
      </div>

      {asking ? (
        <>
          <h1 style={{ textAlign: "center", marginTop: 18 }}>How did it go?</h1>
          <div className="rs-stack">
            <button className="btn primary" onClick={() => finish("passed")}>
              It passed
            </button>
            <button className="btn" onClick={() => finish("struggling")}>
              Still struggling
            </button>
            <button className="btn ghost" onClick={() => finish("slipped")}>
              I slipped
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="rs-timer" role="timer" aria-label={`${mm} minutes ${ss} seconds left`}>
            {mm}:{ss}
          </div>
          <div className="rs-stack">
            <button className="btn" onClick={different}>
              Different action
            </button>
            <button className="btn ghost" onClick={() => setEarly(true)}>
              It&apos;s already passed
            </button>
          </div>
        </>
      )}
    </>
  );
}

function Win({ onDone }: { onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 4000);
    return () => clearTimeout(t);
  }, [onDone]);
  return (
    <div className="rs-center" onClick={onDone}>
      <div className="big">Well done.</div>
      <div>That&apos;s a real victory.</div>
      <div className="muted small">Tap to go back</div>
    </div>
  );
}
