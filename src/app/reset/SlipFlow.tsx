"use client";

import { useState } from "react";
import { updateData } from "@/lib/reset/vault";
import { uid } from "@/lib/dates";
import type { ResetData } from "@/lib/reset/data";

/** Gentle by design: no "failure" screen, no streak message. */
export default function SlipFlow({ data, pullId, initialTags, onDone }: { data: ResetData; pullId?: string; initialTags?: string[]; onDone: () => void }) {
  const [step, setStep] = useState<1 | 2>(1);
  const [sel, setSel] = useState<string[]>(initialTags ?? []);
  const [first, setFirst] = useState("");

  function save() {
    const note = first.trim();
    updateData((d) => ({ ...d, slips: [...d.slips, { id: uid(), at: new Date().toISOString(), tags: sel, pullId, ...(note ? { firstMoment: note } : {}) }] }));
    setStep(2);
  }

  if (step === 2) {
    const link = data.confessionLink.trim();
    return (
      <div className="stack" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div className="rs-card">
          <div>
            <div className="rs-label">Pray</div>
            <div className="rs-prayer">{data.contrition}</div>
          </div>
          <div className="rs-step" style={{ fontSize: "1.2rem" }}>
            God&apos;s mercy is bigger than this. Get back up.
          </div>
        </div>
        <div className="rs-note" style={{ margin: 0 }}>
          Go to confession when you can.
          {link && (
            <>
              {" "}
              <a href={/^https?:\/\//i.test(link) ? link : `https://${link}`} target="_blank" rel="noreferrer">
                Confession times
              </a>
            </>
          )}
        </div>
        <button className="btn primary block" style={{ minHeight: 56 }} onClick={onDone}>
          Done
        </button>
      </div>
    );
  }

  return (
    <>
      <button className="rs-back" onClick={onDone}>
        ‹ Back
      </button>
      <h1>What was going on?</h1>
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
      <label className="field">
        <span className="muted small">When was the first moment you noticed where it was heading? (optional)</span>
        <input type="text" value={first} onChange={(e) => setFirst(e.target.value)} placeholder="e.g. scrolling in bed around 11" />
      </label>
      <div className="rs-actions" style={{ marginTop: 12 }}>
        <button className="btn primary" onClick={save}>
          Next
        </button>
      </div>
    </>
  );
}
