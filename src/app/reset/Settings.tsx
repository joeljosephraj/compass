"use client";

import { useState } from "react";
import { changePin, eraseAll, setReminder, updateData, useVaultMeta } from "@/lib/reset/vault";
import { csvExport, type ResetData } from "@/lib/reset/data";

function download(name: string, type: string, text: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

const digits = (s: string) => s.replace(/\D/g, "").slice(0, 6);

export default function Settings({ data, onBack }: { data: ResetData; onBack: () => void }) {
  const meta = useVaultMeta();
  const [oldPin, setOldPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [again, setAgain] = useState("");
  const [pinMsg, setPinMsg] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const reminder = meta?.reminder ?? { on: false, time: "22:00" };
  const stamp = new Date().toISOString().slice(0, 10);

  async function savePin() {
    if (newPin.length < 4) return setPinMsg("Use 4 to 6 digits.");
    if (newPin !== again) return setPinMsg("The new PINs don't match.");
    const ok = await changePin(oldPin, newPin);
    setPinMsg(ok ? "PIN changed." : "Current PIN isn't right.");
    if (ok) {
      setOldPin("");
      setNewPin("");
      setAgain("");
    }
  }

  async function toggleReminder(on: boolean) {
    setReminder({ ...reminder, on });
    if (on && "Notification" in window && Notification.permission === "default") {
      try {
        await Notification.requestPermission();
      } catch {
        // Not supported here: the dot on the tab still works.
      }
    }
  }

  const pinInput = (value: string, set: (v: string) => void, label: string) => (
    <input type="password" inputMode="numeric" autoComplete="off" aria-label={label} placeholder={label} value={value} onChange={(e) => set(digits(e.target.value))} />
  );

  return (
    <>
      <button className="rs-back" onClick={onBack}>
        ‹ Back
      </button>
      <h1>Settings</h1>

      <h2>PIN</h2>
      <div className="card stack">
        {pinInput(oldPin, setOldPin, "Current PIN")}
        {pinInput(newPin, setNewPin, "New PIN (4–6 digits)")}
        {pinInput(again, setAgain, "New PIN again")}
        <button className="btn" onClick={() => void savePin()} disabled={!oldPin || !newPin}>
          Change PIN
        </button>
        {pinMsg && <div className="small muted">{pinMsg}</div>}
      </div>

      <h2>Confession times</h2>
      <input type="url" placeholder="Link to your parish's times" value={data.confessionLink} onChange={(e) => updateData((d) => ({ ...d, confessionLink: e.target.value }))} />

      <h2>Night check-in reminder</h2>
      <div className="card stack">
        <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <input type="checkbox" checked={reminder.on} onChange={(e) => void toggleReminder(e.target.checked)} />
          Remind me
        </label>
        {reminder.on && <input type="time" value={reminder.time} onChange={(e) => setReminder({ ...reminder, time: e.target.value || "22:00" })} />}
        <p className="muted small">
          After this time a small dot shows on the Reset tab until you check in, and, if you allow notifications, a notification that says only &quot;Check-in&quot; appears while
          Compass is open.
        </p>
      </div>

      <h2>Display</h2>
      <div className="card">
        <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <input type="checkbox" checked={data.showStreak} onChange={(e) => updateData((d) => ({ ...d, showStreak: e.target.checked }))} />
          Show days since the last slip on the main screen
        </label>
      </div>

      <h2>Your data</h2>
      <div className="card stack">
        <p className="muted small">Kept on this device only, scrambled with your PIN. It isn&apos;t part of the Compass backup in Setup, so export it here if you want a copy.</p>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn" style={{ flex: 1 }} onClick={() => download(`reset-${stamp}.json`, "application/json", JSON.stringify(data, null, 2))}>
            Export JSON
          </button>
          <button className="btn" style={{ flex: 1 }} onClick={() => download(`reset-${stamp}.csv`, "text/csv", csvExport(data))}>
            Export CSV
          </button>
        </div>
        {confirmDelete ? (
          <>
            <p className="small">This erases everything on this page, including your plan and PIN. It can&apos;t be undone.</p>
            <div style={{ display: "flex", gap: 8 }}>
              <button className="btn" style={{ flex: 1 }} onClick={() => setConfirmDelete(false)}>
                Keep it
              </button>
              <button className="btn" style={{ flex: 1 }} onClick={() => void eraseAll()}>
                Yes, delete all
              </button>
            </div>
          </>
        ) : (
          <button className="btn ghost" onClick={() => setConfirmDelete(true)}>
            Delete all data
          </button>
        )}
      </div>
    </>
  );
}
