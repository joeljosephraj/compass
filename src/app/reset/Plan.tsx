"use client";

import { updateData } from "@/lib/reset/vault";
import { uid } from "@/lib/dates";
import type { ResetData } from "@/lib/reset/data";

type Patch = (d: ResetData) => ResetData;
const set = (fn: Patch) => updateData(fn);

function ListEditor({ items, onChange, placeholder, multiline }: { items: string[]; onChange: (next: string[]) => void; placeholder: string; multiline?: boolean }) {
  return (
    <div className="card">
      {items.map((p, i) => (
        <div key={i} className="rs-edit">
          {multiline ? (
            <textarea rows={2} value={p} onChange={(e) => onChange(items.map((x, j) => (j === i ? e.target.value : x)))} />
          ) : (
            <input type="text" value={p} onChange={(e) => onChange(items.map((x, j) => (j === i ? e.target.value : x)))} />
          )}
          <button className="btn ghost small" style={{ alignSelf: "flex-end" }} onClick={() => onChange(items.filter((_, j) => j !== i))}>
            Remove
          </button>
        </div>
      ))}
      <button className="btn small" onClick={() => onChange([...items, ""])}>
        + {placeholder}
      </button>
    </div>
  );
}

export default function Plan({ data, onBack }: { data: ResetData; onBack: () => void }) {
  return (
    <>
      <button className="rs-back" onClick={onBack}>
        ‹ Back
      </button>
      <h1>My plan</h1>

      <h2>My why</h2>
      <textarea rows={3} value={data.why} placeholder="Why this matters to me. Shown at the top of the action card." onChange={(e) => set((d) => ({ ...d, why: e.target.value }))} />

      <h2>Tags and what to do next</h2>
      <div className="card">
        {data.tags.map((t) => (
          <div key={t.id} className="rs-edit">
            <input type="text" value={t.label} aria-label="Tag" onChange={(e) => set((d) => ({ ...d, tags: d.tags.map((x) => (x.id === t.id ? { ...x, label: e.target.value } : x)) }))} />
            <textarea rows={2} value={t.redirect} aria-label="What to do next" placeholder="What to do next" onChange={(e) => set((d) => ({ ...d, tags: d.tags.map((x) => (x.id === t.id ? { ...x, redirect: e.target.value } : x)) }))} />
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <label className="small muted" style={{ display: "flex", gap: 6, alignItems: "center" }}>
                <input type="checkbox" checked={Boolean(t.early)} onChange={(e) => set((d) => ({ ...d, tags: d.tags.map((x) => (x.id === t.id ? { ...x, early: e.target.checked } : x)) }))} />
                Early sign
              </label>
              <button className="btn ghost small" onClick={() => set((d) => ({ ...d, tags: d.tags.filter((x) => x.id !== t.id), actions: d.actions.map((a) => ({ ...a, tags: a.tags.filter((x) => x !== t.id) })) }))}>
                Remove
              </button>
            </div>
          </div>
        ))}
        <button className="btn small" onClick={() => set((d) => ({ ...d, tags: [...d.tags, { id: uid(), label: "New tag", redirect: "" }] }))}>
          + Tag
        </button>
      </div>
      <p className="muted small" style={{ marginTop: 6 }}>
        &quot;Early sign&quot; tags count towards Earliest catch on Patterns. Write {"{reward}"} to insert your reward.
      </p>

      <h2>My reward</h2>
      <input type="text" value={data.reward} onChange={(e) => set((d) => ({ ...d, reward: e.target.value }))} placeholder="A good way to celebrate" />

      <h2>Actions</h2>
      <div className="card">
        {data.actions.map((a) => (
          <div key={a.id} className="rs-edit">
            <input type="text" value={a.text} aria-label="Action" onChange={(e) => set((d) => ({ ...d, actions: d.actions.map((x) => (x.id === a.id ? { ...x, text: e.target.value } : x)) }))} />
            <div className="rs-minichips" aria-label="Suits these tags">
              {data.tags.map((t) => {
                const on = a.tags.includes(t.id);
                return (
                  <button
                    key={t.id}
                    className={on ? "on" : ""}
                    aria-pressed={on}
                    onClick={() => set((d) => ({ ...d, actions: d.actions.map((x) => (x.id === a.id ? { ...x, tags: on ? x.tags.filter((y) => y !== t.id) : [...x.tags, t.id] } : x)) }))}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <label className="small muted" style={{ display: "flex", gap: 6, alignItems: "center" }}>
                <input type="checkbox" checked={Boolean(a.strong)} onChange={(e) => set((d) => ({ ...d, actions: d.actions.map((x) => (x.id === a.id ? { ...x, strong: e.target.checked } : x)) }))} />
                Strong (offered first when still struggling)
              </label>
              <button className="btn ghost small" onClick={() => set((d) => ({ ...d, actions: d.actions.filter((x) => x.id !== a.id) }))}>
                Remove
              </button>
            </div>
          </div>
        ))}
        <button className="btn small" onClick={() => set((d) => ({ ...d, actions: [...d.actions, { id: uid(), text: "", tags: [] }] }))}>
          + Action
        </button>
      </div>
      <p className="muted small" style={{ marginTop: 6 }}>An action with no tags picked suits anything.</p>

      <h2>Prayers</h2>
      <ListEditor items={data.prayers} placeholder="Prayer" multiline onChange={(prayers) => set((d) => ({ ...d, prayers }))} />

      <h2>After a slip</h2>
      <textarea rows={4} value={data.contrition} onChange={(e) => set((d) => ({ ...d, contrition: e.target.value }))} />

      <h2>Verses</h2>
      <div className="card">
        {data.verses.map((v, i) => (
          <div key={i} className="rs-edit">
            <input type="text" value={v.ref} placeholder="Reference" onChange={(e) => set((d) => ({ ...d, verses: d.verses.map((x, j) => (j === i ? { ...x, ref: e.target.value } : x)) }))} />
            <textarea rows={2} value={v.text} placeholder="Text" onChange={(e) => set((d) => ({ ...d, verses: d.verses.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)) }))} />
            <button className="btn ghost small" style={{ alignSelf: "flex-end" }} onClick={() => set((d) => ({ ...d, verses: d.verses.filter((_, j) => j !== i) }))}>
              Remove
            </button>
          </div>
        ))}
        <button className="btn small" onClick={() => set((d) => ({ ...d, verses: [...d.verses, { ref: "", text: "" }] }))}>
          + Verse
        </button>
      </div>
    </>
  );
}
