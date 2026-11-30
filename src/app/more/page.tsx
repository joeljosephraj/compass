"use client";

import Link from "next/link";
import { useNow } from "@/lib/store";
import { dayKey, logicalDay } from "@/lib/dates";
import { ADVENT_LINK_UNTIL, ADVENT_START } from "@/lib/advent";

const LINKS = [
  { href: "/calendar", title: "Calendar", desc: "The next two weeks, with classes, events, gym and Mass" },
  { href: "/checkin", title: "Evening check-in", desc: "Examen, class attendance and tomorrow's one thing" },
  { href: "/settings", title: "Setup", desc: "Calendars, classes, prayer practices and backups" },
];

export default function More() {
  const now = useNow();
  const today = now ? dayKey(logicalDay(now)) : "";
  // Temporary Advent link, so the tab can still be reached after it's hidden or the fortnight ends.
  const links =
    today >= ADVENT_START && today <= ADVENT_LINK_UNTIL
      ? [{ href: "/advent", title: "Advent promises", desc: "Your daily Advent checklist, 30 Nov to 13 Dec" }, ...LINKS]
      : LINKS;
  return (
    <>
      <h1>More</h1>
      <div className="list morelist" style={{ marginTop: 16 }}>
        {links.map((l) => (
          <Link key={l.href} href={l.href} className="row">
            <div className="grow">
              <div className="title">{l.title}</div>
              <div className="meta">{l.desc}</div>
            </div>
            <span className="muted" aria-hidden="true">›</span>
          </Link>
        ))}
      </div>
    </>
  );
}
