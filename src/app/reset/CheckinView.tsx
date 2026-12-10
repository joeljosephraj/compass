"use client";

import { useState } from "react";
import { markCheckinDone, updateData } from "@/lib/reset/vault";
import { dayKey } from "@/lib/dates";
import { MOODS, type CheckIn, type ResetData } from "@/lib/reset/data";

/** Night check-in: three taps, saved as soon as all three are answered. */
export default function CheckinView({ data, onDone }: { data: ResetData; onDone: () => void }) {
  const today = dayKey(new Date());
  const [c, setC] = useState<Partial<CheckIn>>(data.checkins[today] ?? {});

  function set(patch: Partial<CheckIn>) {
    const next = { ...c, ...patch };
    setC(next);
    if (next.mood && next.daydream && next.prayed !== undefined) {
      updateData((d) => ({ ...d, checkins: { ...d.checkins, [today]: next as CheckIn } }));
      markCheckinDone(today);
    }
  }

  const done = Boolean(c.mood && c.daydream && c.prayed !== undefined);
  const chip = (on: boolean, label: string, onClick: () => void) => (
    <button key={label} className={on ? "rs-tag on" : "rs-tag"} aria-pressed={on} onClick={onClick}>
      {label}
    </button>
  );

  return (
    <>
      <button className="rs-back" onClick={onDone}>
        ‹ Back
      </button>
      <h1>Check-in</h1>
      <h2>Today, in one word</h2>
      <div className="rs-chips">{MOODS.map((m) => chip(c.mood === m, m, () => set({ mood: m })))}</div>
      <h2>Daydream much today?</h2>
      <div className="rs-chips">
        {chip(c.daydream === "yes", "Yes", () => set({ daydream: "yes" }))}
        {chip(c.daydream === "little", "A little", () => set({ daydream: "little" }))}
        {chip(c.daydream === "no", "No", () => set({ daydream: "no" }))}
      </div>
      <h2>Pray today?</h2>
      <div className="rs-chips">
        {chip(c.prayed === true, "Yes", () => set({ prayed: true }))}
        {chip(c.prayed === false, "No", () => set({ prayed: false }))}
      </div>
      {done && (
        <button className="btn primary block" style={{ marginTop: 24, minHeight: 52 }} onClick={onDone}>
          Saved. Done
        </button>
      )}
    </>
  );
}
