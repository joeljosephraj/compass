"use client";

import { getState, readPasscode, update } from "./store";
import { addDays, dayKey, logicalDay, uid } from "./dates";
import { busyForPlanner } from "./timeline";
import { allDocTexts, saveDocText } from "./docstore";
import { extractText, topChunks } from "./extract";
import type { AppState, Assessment, Module, StudyPlan, Topic } from "./types";

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-compass-passcode": readPasscode() },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({ error: `Server error ${res.status}` }));
  if (!res.ok) throw new Error(data.error ?? `Server error ${res.status}`);
  return data as T;
}

interface Digest {
  moduleCode: string;
  moduleName: string;
  docKind: string;
  summary: string;
  topics: { week: number | null; title: string; keyPoints: string[] }[];
  assessments: { title: string; type: string; due: string | null; weight: number | null; notes: string }[];
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Fold a new file's digest into its module, without duplicating topics or assessments already known. */
function mergeDigest(m: Module, d: Digest): Module {
  const topics: Topic[] = m.topics.map((t) => ({ ...t }));
  for (const t of d.topics) {
    const existing = topics.find((x) => norm(x.title) === norm(t.title));
    if (existing) {
      existing.keyPoints = Array.from(new Set([...existing.keyPoints, ...t.keyPoints])).slice(0, 10);
      existing.week ??= t.week;
    } else {
      topics.push({ id: uid(), week: t.week, title: t.title, keyPoints: t.keyPoints, status: "todo" });
    }
  }
  const assessments: Assessment[] = m.assessments.map((a) => ({ ...a }));
  for (const a of d.assessments) {
    const existing = assessments.find((x) => norm(x.title) === norm(a.title));
    if (existing) {
      existing.due ??= a.due;
      existing.weight ??= a.weight;
      if (a.notes && !existing.notes) existing.notes = a.notes;
    } else {
      assessments.push({ id: uid(), title: a.title, type: a.type, due: a.due, weight: a.weight, notes: a.notes || undefined });
    }
  }
  topics.sort((a, b) => (a.week ?? 99) - (b.week ?? 99));
  return {
    ...m,
    code: m.code || d.moduleCode,
    name: m.name || d.moduleName,
    summary: d.docKind === "overview" || !m.summary ? d.summary : m.summary,
    topics,
    assessments,
  };
}

/**
 * Read a file on the device, send only its text to be summarised, and file the summary under a module.
 * moduleId: an existing module, or undefined to use (or create) the module the file says it belongs to.
 */
export async function ingestFile(file: File, moduleId?: string): Promise<{ module: string; topics: number; assessments: number; truncated: boolean }> {
  const text = await extractText(file);
  if (text.trim().length < 50) throw new Error(`${file.name}: no readable text (scanned slides need a text PDF).`);
  const hint = moduleId ? getState().modules.find((m) => m.id === moduleId) : undefined;
  const { digest, truncated } = await post<{ digest: Digest; truncated: boolean }>("/api/study/digest", {
    fileName: file.name,
    text,
    moduleHint: hint ? `${hint.code} ${hint.name}` : undefined,
    today: dayKey(),
  });

  const docId = uid();
  let target = moduleId;
  update((s) => {
    let modules = [...s.modules];
    if (!target) {
      const match = modules.find((m) => digest.moduleCode && norm(m.code) === norm(digest.moduleCode));
      if (match) target = match.id;
      else {
        target = uid();
        modules.push({ id: target, code: digest.moduleCode || file.name.replace(/\.[^.]+$/, ""), name: digest.moduleName, summary: "", topics: [], assessments: [], docs: [] });
      }
    }
    modules = modules.map((m) =>
      m.id === target
        ? { ...mergeDigest(m, digest), docs: [...m.docs, { id: docId, name: file.name, kind: digest.docKind, chars: text.length, addedAt: new Date().toISOString() }] }
        : m,
    );
    return { ...s, modules };
  });
  await saveDocText({ id: docId, moduleId: target!, name: file.name, text });
  const mod = getState().modules.find((m) => m.id === target)!;
  return { module: mod.code, topics: digest.topics.length, assessments: digest.assessments.length, truncated };
}

/** The compact view of modules the AI sees: no full text, just structure and progress. */
export function compactModules(s: AppState) {
  return s.modules.map((m) => ({
    code: m.code,
    name: m.name,
    summary: m.summary,
    assessments: m.assessments.map((a) => ({ title: a.title, type: a.type, due: a.due, weight: a.weight, notes: a.notes })),
    topics: m.topics.map((t) => ({ week: t.week, title: t.title, status: t.status })),
  }));
}

export async function buildPlan(instruction?: string): Promise<StudyPlan> {
  const s = getState();
  const now = new Date();
  const today = logicalDay(now);
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i));
  const done = s.plan?.blocks.filter((b) => b.done).map((b) => `${b.date} ${b.moduleCode}: ${b.topic}`) ?? [];
  const { plan } = await post<{ plan: Omit<StudyPlan, "createdAt" | "blocks"> & { blocks: Omit<StudyPlan["blocks"][number], "id" | "done">[] } }>(
    "/api/study/plan",
    {
      now: now.toString(),
      today: dayKey(today),
      horizonDays: 14,
      modules: compactModules(s),
      deadlines: s.deadlines.filter((d) => !d.done).map((d) => ({ title: d.title, module: d.course, due: d.due })),
      busy: busyForPlanner(s, days),
      prefs: s.studyPrefs,
      instruction,
      previous: s.plan ? { summary: s.plan.summary, completed: done } : undefined,
    },
  );
  const todayKey = dayKey(today);
  // Keep finished blocks from earlier days as history; replace everything from today on.
  const kept = (s.plan?.blocks ?? []).filter((b) => b.date < todayKey || (b.done && b.date === todayKey));
  const next: StudyPlan = {
    createdAt: now.toISOString(),
    summary: plan.summary,
    priorities: plan.priorities,
    blocks: [
      ...kept,
      ...plan.blocks
        .filter((b) => /^\d{4}-\d{2}-\d{2}$/.test(b.date) && /^\d{2}:\d{2}$/.test(b.start) && /^\d{2}:\d{2}$/.test(b.end))
        .map((b) => ({ ...b, id: uid(), done: false })),
    ],
  };
  update((st) => ({ ...st, plan: next }));
  return next;
}

export async function askTutor(question: string): Promise<{ answer: string; replan: string | null }> {
  const s = getState();
  const texts = await allDocTexts();
  const excerpts = topChunks(question, texts.map((t) => ({ name: t.name, text: t.text })));
  const todayKey = dayKey(logicalDay());
  const res = await post<{ answer: string; replan: string | null }>("/api/study/ask", {
    question,
    now: new Date().toString(),
    modules: compactModules(s),
    plan: s.plan
      ? { summary: s.plan.summary, upcoming: s.plan.blocks.filter((b) => b.date >= todayKey).slice(0, 40).map((b) => `${b.date} ${b.start}-${b.end} ${b.moduleCode}: ${b.topic} (${b.activity})${b.done ? " [done]" : ""}`) }
      : null,
    excerpts,
    history: s.tutorChat.slice(-6).map((t) => ({ role: t.role, text: t.text })),
  });
  const at = new Date().toISOString();
  update((st) => ({
    ...st,
    tutorChat: [...st.tutorChat, { role: "user" as const, text: question, at }, { role: "assistant" as const, text: res.answer, at }].slice(-40),
  }));
  return res;
}

export function toggleBlock(id: string) {
  update((s) => {
    if (!s.plan) return s;
    const block = s.plan.blocks.find((b) => b.id === id);
    const blocks = s.plan.blocks.map((b) => (b.id === id ? { ...b, done: !b.done } : b));
    // Finishing a study block also ticks the Study habit for that day.
    const habitLog =
      block && !block.done && s.habits.some((h) => h.id === "study")
        ? { ...s.habitLog, [block.date]: { ...(s.habitLog[block.date] ?? {}), study: "done" as const } }
        : s.habitLog;
    return { ...s, habitLog, plan: { ...s.plan, blocks } };
  });
}

export { extractText };
