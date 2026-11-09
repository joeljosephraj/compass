import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { MODEL, aiError, client, guard } from "@/lib/ai-server";

export const maxDuration = 300;

const Plan = z.object({
  summary: z.string().describe("3-5 sentences to the student: the strategy for the next two weeks and why, in plain encouraging language"),
  priorities: z.array(z.string()).describe("Ordered list of the 3-6 most important things, each one line"),
  blocks: z.array(
    z.object({
      date: z.string().describe("YYYY-MM-DD"),
      start: z.string().describe("HH:MM 24h"),
      end: z.string().describe("HH:MM 24h"),
      moduleCode: z.string(),
      topic: z.string().describe("Specific topic or assessment, e.g. 'Week 3: Natural law'"),
      activity: z.string().describe("Concrete task, e.g. 'Read slides 1-30 and write a one-page summary', 'Past paper Q2 timed'"),
    }),
  ),
});

export async function POST(request: Request) {
  const blocked = guard(request);
  if (blocked) return blocked;

  let body: {
    now?: string;
    today?: string;
    horizonDays?: number;
    modules?: unknown;
    deadlines?: unknown;
    busy?: unknown;
    prefs?: unknown;
    instruction?: string;
    keepBefore?: string;
    previous?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Bad request" }, { status: 400 });
  }

  const input = JSON.stringify({
    now: body.now,
    today: body.today,
    horizonDays: body.horizonDays ?? 14,
    preferences: body.prefs,
    modules: body.modules,
    otherDeadlines: body.deadlines,
    busyTimes: body.busy,
    previousPlan: body.previous,
  }).slice(0, 400_000);

  try {
    const response = await client().messages.parse({
      model: MODEL,
      max_tokens: 16000,
      output_config: { effort: "medium", format: zodOutputFormat(Plan) },
      system:
        "You are an expert academic coach building a catch-up study timetable for a university student in Ireland (UCD) who is around week 9-10 of a 12-week trimester, " +
        "has missed nearly every lecture, and is starting each module from scratch. The goal is the highest possible GPA by the end of the semester.\n" +
        "Rules:\n" +
        "- Triage by urgency x weight: assessments due soonest and worth the most come first; anything due in the next few days gets blocks immediately.\n" +
        "- For exams, cover the highest-yield topics first (those the module overview emphasises or that past assessments focus on), then fill in the rest; finish with active recall and past papers.\n" +
        "- Topics marked done need only spaced review; topics marked learning need practice.\n" +
        "- Never overlap a busy time (classes, events, gym, Mass). Leave 15 minutes either side of busy times for travel.\n" +
        "- Respect the earliest/latest times and daily hour targets in preferences. Blocks are 45-120 minutes. Put the hardest work earlier in the day.\n" +
        "- Encourage attending remaining lectures and labs: they are in busy times; don't schedule over them.\n" +
        "- Plan from 'now' onward (never before it) through the horizon. Every block must be concrete enough to start without thinking.\n" +
        "- If an instruction from the student is given, follow it and adjust the plan accordingly.",
      messages: [
        {
          role: "user",
          content: `${body.instruction ? `Student's instruction: ${body.instruction.slice(0, 2000)}\n\n` : ""}<data>\n${input}\n</data>`,
        },
      ],
    });
    if (response.stop_reason === "refusal" || !response.parsed_output) {
      return Response.json({ error: "Couldn't build a plan this time. Try again." }, { status: 502 });
    }
    return Response.json({ plan: response.parsed_output });
  } catch (err) {
    return aiError(err);
  }
}
