import Link from "next/link";

const LINKS = [
  { href: "/calendar", title: "Calendar", desc: "The next two weeks, with classes, events, gym, Mass and study" },
  { href: "/deadlines", title: "Deadlines", desc: "Coursework due dates, broken into steps" },
  { href: "/checkin", title: "Evening check-in", desc: "Examen, class attendance and tomorrow's one thing" },
  { href: "/settings", title: "Setup", desc: "Calendars, classes, prayer practices, AI passcode and backups" },
];

export default function More() {
  return (
    <>
      <h1>More</h1>
      <div className="list morelist" style={{ marginTop: 16 }}>
        {LINKS.map((l) => (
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
