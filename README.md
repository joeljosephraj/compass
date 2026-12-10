# Compass

A personal assistant web app for study, prayer and daily life. It installs to your phone's home screen and works like an app.

## What's in this first version

- **Today**: your one thing for the day, today's schedule, what's due this week, the liturgical day (season, feasts, Mass obligations, Friday penance) and your prayer checklist.
- **Deadlines**: add coursework, break it into small steps, pick up due dates found in your Brightspace calendar, and deal with anything overdue.
- **Calendar**: the next 14 days from your connected calendars (Outlook, Brightspace, Google) plus classes you add by hand.
- **Check-in**: a 2-minute evening examen. Mark which classes you went to (missed ones go on a catch-up list), tick off prayers, and set tomorrow's one thing.
- **Reset**: a PIN-locked page for quick check-ins when you feel a pull, with one action and a 5-minute timer, plus patterns over time. Its data is encrypted with the PIN and kept on this device only (not in the Setup backup; export it from Reset's own settings).
- **Setup**: connect calendars, add weekly classes, edit your prayer practices, back up your data.

Data is stored on your device (browser storage). Use Setup, then Download backup, to keep a copy.

## Study help

Study planning and tutoring happen with Claude in the Compass project, not in the app, so they run on your Claude subscription with no API bill. Claude can add tasks to the app through `public/claude-tasks.json`.

## Run it locally

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

## Put it online (free, about 10 minutes)

1. Push this folder to a GitHub repository.
2. Go to https://vercel.com, sign in with GitHub, and choose **Add New Project**. Pick the repository and press **Deploy**. Vercel detects Next.js automatically.
3. Open the site on your phone.
   - **iPhone**: Safari, Share button, **Add to Home Screen**.
   - **Android**: Chrome menu, **Install app** (or Add to Home screen).

## Tech

Next.js 16 (App Router) as a PWA, `ical.js` for calendar feeds (fetched server-side at `/api/calendar`, which only allows public addresses).

## Next ideas

- Push notifications: morning brief and "class in 20 minutes" reminders.
- Sign-in and sync between phone and laptop (Supabase).
- Physical pillar: sleep, meals, exercise, and habits or vices to track.
- Intellectual pillar: reading list and daily reading time.
- Weekly review on Sundays that rebuilds your catch-up plan.
