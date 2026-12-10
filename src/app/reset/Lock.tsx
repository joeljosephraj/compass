"use client";

import { useEffect, useState } from "react";
import { createVault, eraseAll, unlock, type VaultMeta } from "@/lib/reset/vault";

function Keypad({ onDigit, onBack, left }: { onDigit: (d: string) => void; onBack: () => void; left?: React.ReactNode }) {
  return (
    <div className="rs-keypad">
      {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
        <button key={d} type="button" onClick={() => onDigit(d)}>
          {d}
        </button>
      ))}
      {left ?? <span />}
      <button type="button" onClick={() => onDigit("0")}>
        0
      </button>
      <button type="button" className="plain" onClick={onBack} aria-label="Delete">
        ⌫
      </button>
    </div>
  );
}

function Dots({ n, of }: { n: number; of: number }) {
  return (
    <div className="rs-dots" aria-hidden="true">
      {Array.from({ length: of }, (_, i) => (
        <span key={i} className={i < n ? "on" : ""} />
      ))}
    </div>
  );
}

/** PIN entry, or first-time PIN setup. Wording here is neutral: this shows before unlock. */
export default function Lock({ meta }: { meta: VaultMeta | null }) {
  const [pin, setPin] = useState("");
  const [first, setFirst] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);

  const setup = !meta;

  // Physical keyboards work too.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) add(e.key);
      else if (e.key === "Backspace") setPin((p) => p.slice(0, -1));
      else if (e.key === "Enter" && setup) submitSetup();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  async function tryUnlock(p: string) {
    setBusy(true);
    const ok = await unlock(p);
    setBusy(false);
    if (!ok) {
      setMsg("Try again");
      setPin("");
    }
  }

  function add(d: string) {
    if (busy) return;
    setMsg("");
    const next = (pin + d).slice(0, 6);
    setPin(next);
    if (meta && next.length === meta.pinLen) void tryUnlock(next);
  }

  async function submitSetup() {
    if (pin.length < 4) {
      setMsg("Use 4 to 6 digits");
      return;
    }
    if (first === null) {
      setFirst(pin);
      setPin("");
      setMsg("");
      return;
    }
    if (first !== pin) {
      setFirst(null);
      setPin("");
      setMsg("Those didn't match. Start again.");
      return;
    }
    setBusy(true);
    await createVault(pin);
    setBusy(false);
  }

  if (forgot) {
    return (
      <div className="rs-lock">
        <h1>Reset</h1>
        <p className="muted" style={{ textAlign: "center", maxWidth: 320 }}>
          A forgotten PIN can&apos;t be recovered. You can clear this page and start again with a new PIN. Everything on it will be erased.
        </p>
        <div className="rs-stack" style={{ width: "100%", maxWidth: 320 }}>
          <button className="btn" onClick={() => void eraseAll().then(() => setForgot(false))}>
            Erase and start again
          </button>
          <button className="btn ghost" onClick={() => setForgot(false)}>
            Back
          </button>
        </div>
      </div>
    );
  }

  const title = setup ? (first === null ? "Choose a PIN" : "Enter it again") : "Enter PIN";
  return (
    <div className="rs-lock">
      <h1>Reset</h1>
      <div className="muted">{busy ? "…" : msg || title}</div>
      <Dots n={pin.length} of={setup ? Math.max(4, Math.min(6, pin.length + (pin.length < 6 ? 1 : 0))) : meta.pinLen} />
      <Keypad
        onDigit={add}
        onBack={() => setPin((p) => p.slice(0, -1))}
        left={
          setup ? (
            <button type="button" className="plain" onClick={() => void submitSetup()} disabled={busy}>
              OK
            </button>
          ) : (
            <button type="button" className="plain" onClick={() => setForgot(true)}>
              Forgot
            </button>
          )
        }
      />
      {setup && <p className="muted small" style={{ textAlign: "center", maxWidth: 300 }}>4 to 6 digits. Only a scrambled form of it is kept.</p>}
    </div>
  );
}
