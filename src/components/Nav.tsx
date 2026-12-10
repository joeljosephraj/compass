"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { useAppState, useNow } from "@/lib/store";
import { useVaultMeta } from "@/lib/reset/vault";
import { dayKey, logicalDay } from "@/lib/dates";
import { showAdventTab } from "@/lib/advent";

const TABS = [
  { href: "/", label: "Today", icon: "M12 3v2M12 19v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M3 12h2M19 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4M12 8a4 4 0 100 8 4 4 0 000-8z", match: ["/"] },
  { href: "/deadlines", label: "Deadlines", icon: "M9 11l3 3 8-8M20 12v7a2 2 0 01-2 2H6a2 2 0 01-2-2V5a2 2 0 012-2h9", match: ["/deadlines"] },
  { href: "/habits", label: "Habits", icon: "M12 21a9 9 0 100-18 9 9 0 000 18zM8 12l3 3 5-6", match: ["/habits"] },
  { href: "/tasks", label: "Tasks", icon: "M8 6h13M8 12h13M8 18h13M3.5 6l1 1 2-2M3.5 12l1 1 2-2M3.5 18l1 1 2-2", match: ["/tasks"] },
  { href: "/more", label: "More", icon: "M5 12h.01M12 12h.01M19 12h.01", match: ["/more", "/calendar", "/checkin", "/settings"] },
];

// Neutral name and icon on purpose (see src/app/reset).
const RESET_TAB = { href: "/reset", label: "Reset", icon: "M20 12a8 8 0 1 1-2.34-5.66M20 4v4h-4", match: ["/reset"] };

// Shown from 30 Nov until hidden from the Advent tab (see src/lib/advent.ts).
const ADVENT_TAB = { href: "/advent", label: "Advent", icon: "M9 10h6v11H9zM12 3c1.6 1.9 1.6 3.6 0 4.8-1.6-1.2-1.6-2.9 0-4.8z", match: ["/advent"] };

export default function Nav() {
  const path = usePathname();
  const state = useAppState();
  const now = useNow();
  const meta = useVaultMeta();
  const base = [...TABS.slice(0, 4), RESET_TAB, TABS[4]];
  const tabs = now && showAdventTab(state, dayKey(logicalDay(now))) ? [...base.slice(0, 4), ADVENT_TAB, ...base.slice(4)] : base;

  // Night check-in reminder: a dot on the tab, plus a notification that says only "Check-in".
  const today = now ? dayKey(now) : "";
  const hhmm = now ? `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}` : "";
  const checkinDue = Boolean(meta?.reminder.on && now && hhmm >= meta.reminder.time && meta.lastCheckin !== today);
  useEffect(() => {
    if (!checkinDue || !("Notification" in window) || Notification.permission !== "granted") return;
    if (localStorage.getItem("compass:reset:notified") === today) return;
    localStorage.setItem("compass:reset:notified", today);
    const opts = { tag: "checkin", data: { url: "/reset" } };
    navigator.serviceWorker?.getRegistration().then((r) => {
        if (r) return r.showNotification("Check-in", opts);
        new Notification("Check-in", opts);
      }).catch(() => {});
  }, [checkinDue, today]);

  return (
    <nav className="tabbar" aria-label="Main">
      {tabs.map((t) => {
        const active = t.href === "/" ? path === "/" : t.match.some((m) => path.startsWith(m));
        return (
          <Link key={t.href} href={t.href} className={active ? "tab active" : "tab"} aria-current={active ? "page" : undefined}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth={t.href === "/more" ? 3 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={t.icon} />
            </svg>
            <span>{t.label}</span>
            {t.href === "/reset" && checkinDue && <i className="tab-dot" aria-hidden="true" />}
          </Link>
        );
      })}
    </nav>
  );
}
