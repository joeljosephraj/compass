"use client";

// Storage for the Reset page. Everything except a few neutral settings is encrypted with a key
// derived from the PIN, so the page's entries can't be read from browser storage without it.
// Only a hash of the PIN is stored. This runs entirely in the browser: with a 4–6 digit PIN it is
// discretion and protection from a casual look, not strong security against someone with the device.

import { useSyncExternalStore } from "react";
import { DEFAULT_DATA, type ResetData } from "./data";

const KEY = "compass:reset";
const ITERATIONS = 250_000;

/** Stored in plain text: nothing here says what the page is for. */
export interface VaultMeta {
  v: 1;
  salt: string;
  iter: number;
  check: string; // SHA-256 of the verification half of the PBKDF2 output
  pinLen: number;
  iv: string;
  data: string; // AES-GCM ciphertext of ResetData
  reminder: { on: boolean; time: string };
  lastCheckin?: string; // YYYY-MM-DD of the last night check-in, for the reminder dot
}

function b64(b: ArrayBuffer | Uint8Array): string {
  const bytes = b instanceof Uint8Array ? b : new Uint8Array(b);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const enc = new TextEncoder();
const dec = new TextDecoder();

async function derive(pin: string, salt: Uint8Array, iter: number): Promise<{ check: string; key: CryptoKey }> {
  const base = await crypto.subtle.importKey("raw", enc.encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations: iter }, base, 512));
  const check = b64(await crypto.subtle.digest("SHA-256", bits.slice(0, 32)));
  const key = await crypto.subtle.importKey("raw", bits.slice(32), "AES-GCM", false, ["encrypt", "decrypt"]);
  return { check, key };
}

async function seal(key: CryptoKey, data: ResetData): Promise<{ iv: string; data: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(JSON.stringify(data)));
  return { iv: b64(iv), data: b64(ct) };
}

// ---- plain-text meta, readable while locked ----

let metaCache: VaultMeta | null | undefined;
const metaListeners = new Set<() => void>();

function readMeta(): VaultMeta | null {
  if (metaCache !== undefined) return metaCache;
  try {
    const raw = localStorage.getItem(KEY);
    metaCache = raw ? (JSON.parse(raw) as VaultMeta) : null;
  } catch {
    metaCache = null;
  }
  return metaCache;
}

function writeMeta(m: VaultMeta | null) {
  metaCache = m;
  try {
    if (m) localStorage.setItem(KEY, JSON.stringify(m));
    else localStorage.removeItem(KEY);
  } catch {
    // Storage blocked: keep the in-memory copy for this session.
  }
  metaListeners.forEach((l) => l());
}

function subscribeMeta(l: () => void) {
  metaListeners.add(l);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      metaCache = undefined;
      l();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    metaListeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

/** Undefined while prerendering, null when the page hasn't been set up. */
export function useVaultMeta(): VaultMeta | null | undefined {
  return useSyncExternalStore(subscribeMeta, readMeta, () => undefined);
}

export function setReminder(reminder: VaultMeta["reminder"]) {
  const m = readMeta();
  if (m) writeMeta({ ...m, reminder });
}

export function markCheckinDone(day: string) {
  const m = readMeta();
  if (m) writeMeta({ ...m, lastCheckin: day });
}

// ---- unlocked session (in memory only) ----

let session: { key: CryptoKey; data: ResetData } | null = null;
const sessionListeners = new Set<() => void>();
let writeChain: Promise<void> = Promise.resolve();

function emit() {
  sessionListeners.forEach((l) => l());
}

export function useUnlocked(): ResetData | null {
  return useSyncExternalStore(
    (l) => {
      sessionListeners.add(l);
      return () => sessionListeners.delete(l);
    },
    () => session?.data ?? null,
    () => null,
  );
}

export async function createVault(pin: string): Promise<void> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const { check, key } = await derive(pin, salt, ITERATIONS);
  const data = DEFAULT_DATA();
  const sealed = await seal(key, data);
  writeMeta({ v: 1, salt: b64(salt), iter: ITERATIONS, check, pinLen: pin.length, ...sealed, reminder: { on: false, time: "22:00" } });
  session = { key, data };
  emit();
}

/** True when the PIN was right and the page is now open. */
export async function unlock(pin: string): Promise<boolean> {
  const m = readMeta();
  if (!m) return false;
  const { check, key } = await derive(pin, unb64(m.salt), m.iter);
  if (check !== m.check) return false;
  try {
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(m.iv) as BufferSource }, key, unb64(m.data) as BufferSource);
    session = { key, data: { ...DEFAULT_DATA(), ...(JSON.parse(dec.decode(pt)) as Partial<ResetData>) } };
  } catch {
    return false;
  }
  emit();
  return true;
}

export function lock() {
  if (!session) return;
  session = null;
  emit();
}

export function isUnlocked() {
  return session !== null;
}

/** Change the open page's data; the encrypted copy is saved in the background, in order. */
export function updateData(fn: (d: ResetData) => ResetData) {
  if (!session) return;
  const s = session;
  const next = fn(s.data);
  if (next === s.data) return;
  s.data = next;
  emit();
  const snapshot = s.data;
  writeChain = writeChain.then(async () => {
    const sealed = await seal(s.key, snapshot);
    const m = readMeta();
    if (m) writeMeta({ ...m, ...sealed });
  });
}

export async function changePin(oldPin: string, newPin: string): Promise<boolean> {
  const m = readMeta();
  if (!m || !session) return false;
  const old = await derive(oldPin, unb64(m.salt), m.iter);
  if (old.check !== m.check) return false;
  await writeChain;
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const { check, key } = await derive(newPin, salt, ITERATIONS);
  const sealed = await seal(key, session.data);
  writeMeta({ ...readMeta()!, salt: b64(salt), iter: ITERATIONS, check, pinLen: newPin.length, ...sealed });
  session = { key, data: session.data };
  emit();
  return true;
}

/** Erase the page's data and PIN from this device. */
export async function eraseAll() {
  await writeChain;
  session = null;
  writeMeta(null);
  emit();
}
