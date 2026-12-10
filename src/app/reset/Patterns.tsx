"use client";

import { addDays, dayKey, startOfDay } from "@/lib/dates";
import { actionRecord, type ResetData } from "@/lib/reset/data";

const WEEKS = 8;

function weekStart(d: Date): Date {
  const s = startOfDay(d);
  return addDays(s, -((s.getDay() + 6) % 7));
}

function countTags(lists: string[][]): Map<string, number> {
  const m = new Map<string, number>();
  for (const l of lists) for (const t of l) m.set(t, (m.get(t) ?? 0) + 1);
  return m;
}

function Bars({ groups, labels, names }: { groups: { win: number; slip: number; title: string }[]; labels: string[]; names: [string, string] }) {
  const max = Math.max(1, ...groups.flatMap((g) => [g.win, g.slip]));
  return (
    <>
      <div className="rs-legend">
        <span>
          <i style={{ background: "var(--win)" }} />
          {names[0]}
        </span>
        <span>
          <i style={{ background: "var(--slip)" }} />
          {names[1]}
        </span>
      </div>
      <div className="rs-bars">
        {groups.map((g, i) => (
          <div key={i} className="rs-bargroup" title={g.title}>
            <div className="rs-bar win" style={{ height: `${(g.win / max) * 100}%` }} />
            <div className="rs-bar slip" style={{ height: `${(g.slip / max) * 100}%` }} />
          </div>
        ))}
      </div>
      <div className="rs-axis">
        {labels.map((l, i) => (
          <span key={i}>{l}</span>
        ))}
      </div>
    </>
  );
}

function TagList({ data, counts, colour }: { data: ResetData; counts: Map<string, number>; colour: string }) {
  const rows = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  if (!rows.length) return <p className="muted small">Nothing yet.</p>;
  const max = rows[0][1];
  return (
    <div>
      {rows.map(([id, n]) => (
        <div key={id} className="rs-hrow">
          <span>{data.tags.find((t) => t.id === id)?.label ?? id}</span>
          <div className="rs-hbar" style={{ width: `${(n / max) * 100}%`, background: colour }} />
          <span className="n">{n}</span>
        </div>
      ))}
    </div>
  );
}

export default function Patterns({ data, onBack }: { data: ResetData; onBack: () => void }) {
  const now = new Date();
  const thisWeek = weekStart(now);
  const weeks = Array.from({ length: WEEKS }, (_, i) => addDays(thisWeek, -7 * (WEEKS - 1 - i)));
  const weekIdx = (iso: string) => {
    const w = weekStart(new Date(iso)).getTime();
    return weeks.findIndex((x) => x.getTime() === w);
  };

  const wins = Array(WEEKS).fill(0);
  const slips = Array(WEEKS).fill(0);
  const pullsPerWeek = Array(WEEKS).fill(0);
  const earlyPerWeek = Array(WEEKS).fill(0);
  const early = new Set(data.tags.filter((t) => t.early).map((t) => t.id));
  for (const p of data.pulls) {
    const i = weekIdx(p.at);
    if (i < 0) continue;
    if (p.outcome === "passed") wins[i]++;
    if (p.tags.length) {
      pullsPerWeek[i]++;
      if (p.tags.some((t) => early.has(t))) earlyPerWeek[i]++;
    }
  }
  for (const s of data.slips) {
    const i = weekIdx(s.at);
    if (i >= 0) slips[i]++;
  }

  const sum = (a: number[], from: number, to: number) => a.slice(from, to).reduce((x, y) => x + y, 0);
  const recentWins = sum(wins, 4, 8);
  const recentSlips = sum(slips, 4, 8);
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : null);
  const earlyNow = pct(sum(earlyPerWeek, 4, 8), sum(pullsPerWeek, 4, 8));
  const earlyBefore = pct(sum(earlyPerWeek, 0, 4), sum(pullsPerWeek, 0, 4));

  const hours = Array.from({ length: 8 }, () => ({ win: 0, slip: 0 }));
  for (const p of data.pulls) hours[Math.floor(new Date(p.at).getHours() / 3)].win++;
  for (const s of data.slips) hours[Math.floor(new Date(s.at).getHours() / 3)].slip++;

  const works = data.actions
    .map((a) => ({ a, ...actionRecord(data, a.id, []) }))
    .filter((x) => x.shown > 0)
    .sort((x, y) => y.passed / y.shown - x.passed / x.shown || y.shown - x.shown);

  // Night check-ins on days with a slip, to show what tends to come first.
  const slipDays = new Set(data.slips.map((s) => dayKey(new Date(s.at))));
  const moods = new Map<string, number>();
  let daydreamed = 0;
  let notPrayed = 0;
  let matched = 0;
  for (const d of slipDays) {
    const c = data.checkins[d];
    if (!c) continue;
    matched++;
    moods.set(c.mood, (moods.get(c.mood) ?? 0) + 1);
    if (c.daydream !== "no") daydreamed++;
    if (!c.prayed) notPrayed++;
  }
  const topMood = [...moods.entries()].sort((a, b) => b[1] - a[1])[0];

  return (
    <>
      <button className="rs-back" onClick={onBack}>
        ‹ Back
      </button>
      <h1>Patterns</h1>

      <h2>Last 4 weeks</h2>
      <div className="card">
        <div className="rs-stat">
          {recentWins} passed · {recentSlips} {recentSlips === 1 ? "slip" : "slips"}
        </div>
        {recentSlips > 0 && recentWins > 0 && <div className="muted small">{(recentWins / recentSlips).toFixed(1)} times passed for every slip</div>}
      </div>

      <h2>By week</h2>
      <div className="card">
        <Bars
          groups={weeks.map((w, i) => ({ win: wins[i], slip: slips[i], title: `Week of ${w.toLocaleDateString("en-IE", { day: "numeric", month: "short" })}: ${wins[i]} passed, ${slips[i]} slips` }))}
          names={["Passed", "Slips"]}
          labels={weeks.map((w, i) => (i === WEEKS - 1 ? "Now" : w.toLocaleDateString("en-IE", { day: "numeric", month: "numeric" })))}
        />
      </div>

      <h2>Earliest catch</h2>
      <div className="card">
        <div className="rs-stat">{earlyNow === null ? "–" : `${earlyNow}%`}</div>
        <div className="muted small">
          of pulls caught at the {data.tags.filter((t) => t.early).map((t) => t.label.toLowerCase()).join(" / ") || "early"} stage, last 4 weeks
          {earlyBefore !== null && ` (${earlyBefore}% the 4 weeks before)`}. The aim is to see this rise.
        </div>
      </div>

      <h2>Time of day</h2>
      <div className="card">
        <Bars
          groups={hours.map((h, i) => ({ ...h, title: `${String(i * 3).padStart(2, "0")}:00–${String(i * 3 + 3).padStart(2, "0")}:00: ${h.win} pulls, ${h.slip} slips` }))}
          names={["Pulls", "Slips"]}
          labels={hours.map((_, i) => String(i * 3).padStart(2, "0"))}
        />
      </div>

      <h2>What works</h2>
      <div className="card">
        {works.length === 0 ? (
          <p className="muted small">Shows up after a few pulls.</p>
        ) : (
          works.map((x) => (
            <div key={x.a.id} className="rs-hrow" style={{ gridTemplateColumns: "1fr 64px" }}>
              <span>{x.a.text}</span>
              <span className="n">
                {x.passed} of {x.shown}
              </span>
            </div>
          ))
        )}
      </div>

      <h2>Before a pull</h2>
      <div className="card">
        <TagList data={data} counts={countTags(data.pulls.map((p) => p.tags))} colour="var(--win)" />
      </div>
      <h2>Before a slip</h2>
      <div className="card">
        <TagList data={data} counts={countTags(data.slips.map((s) => s.tags))} colour="var(--slip)" />
      </div>

      {matched > 0 && (
        <>
          <h2>Days with a slip</h2>
          <div className="card small">
            {topMood && (
              <div>
                Most often the day felt <strong>{topMood[0]}</strong> ({topMood[1]} of {matched}).
              </div>
            )}
            <div>
              Daydreamed on {daydreamed} of {matched}. Didn&apos;t pray on {notPrayed} of {matched}.
            </div>
          </div>
        </>
      )}
    </>
  );
}
