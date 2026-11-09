import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { MODEL, aiError, client, guard } from "@/lib/ai-server";

export const maxDuration = 300;

const MAX_CHARS = 250_000;

const Digest = z.object({
  moduleCode: z.string().describe("Module code like PHIL20010, or empty string if not stated"),
  moduleName: z.string().describe("Module title, or empty string if not stated"),
  docKind: z.enum(["slides", "overview", "notes", "past_paper", "other"]),
  summary: z.string().describe("2-4 sentences: what this file covers and what matters most for the exam"),
  topics: z.array(
    z.object({
      week: z.number().nullable().describe("Teaching week number if stated, else null"),
      title: z.string(),
      keyPoints: z.array(z.string()).describe("3-6 terse points a student must know"),
    }),
  ),
  assessments: z.array(
    z.object({
      title: z.string(),
      type: z.string().describe("midterm, final exam, assignment, essay, quiz, lab, presentation, other"),
      due: z.string().nullable().describe("YYYY-MM-DD if a date is given or can be inferred, else null"),
      weight: z.number().nullable().describe("Percent of the module grade, else null"),
      notes: z.string().describe("Format, length, what it covers; empty if nothing"),
    }),
  ),
});

export type DigestResult = z.infer<typeof Digest>;

export async function POST(request: Request) {
  const blocked = guard(request);
  if (blocked) return blocked;

  let body: { fileName?: string; text?: string; moduleHint?: string; today?: string; semesterStart?: string };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Bad request" }, { status: 400 });
  }
  const text = (body.text ?? "").slice(0, MAX_CHARS);
  if (text.trim().length < 50) {
    return Response.json({ error: "No readable text in that file. If it's scanned images, export it as a PDF with text." }, { status: 400 });
  }

  try {
    const response = await client().messages.parse({
      model: MODEL,
      max_tokens: 16000,
      output_config: { effort: "low", format: zodOutputFormat(Digest) },
      system:
        "You turn university course material into a compact study digest for a student who has missed most lectures and must catch up fast. " +
        "Be faithful to the document; never invent assessments, dates or weights. Merge slides into topics (aim for one topic per lecture or major section, not per slide). " +
        "Only list assessments the document actually describes. Convert dates to YYYY-MM-DD using the given current date to pick the year. " +
        "This is an Irish university (UCD); the autumn trimester runs September to December with teaching weeks 1-12.",
      messages: [
        {
          role: "user",
          content: `Today: ${body.today ?? new Date().toISOString().slice(0, 10)}\nFile name: ${body.fileName ?? "unknown"}\n${body.moduleHint ? `The student filed this under module: ${body.moduleHint}\n` : ""}${body.text && body.text.length > MAX_CHARS ? "(Text truncated to fit.)\n" : ""}\n<document>\n${text}\n</document>`,
        },
      ],
    });
    if (response.stop_reason === "refusal" || !response.parsed_output) {
      return Response.json({ error: "Couldn't summarise that file. Try another." }, { status: 502 });
    }
    return Response.json({ digest: response.parsed_output, truncated: (body.text?.length ?? 0) > MAX_CHARS });
  } catch (err) {
    return aiError(err);
  }
}
