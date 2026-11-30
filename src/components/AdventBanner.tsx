"use client";

import Link from "next/link";
import { dayScore, showAdventTab } from "@/lib/advent";
import type { AppState } from "@/lib/types";

/** Temporary: a one-line nudge on Today during the Advent fortnight. */
export default function AdventBanner({ state, today }: { state: AppState; today: string }) {
  if (!showAdventTab(state, today)) return null;
  const { done, total } = dayScore(state, today);
  return (
    <Link href="/advent" className="banner accent" style={{ display: "block", textDecoration: "none" }}>
      🕯️ Advent promises: {done} of {total} kept today
    </Link>
  );
}
