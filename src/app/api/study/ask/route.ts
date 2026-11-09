import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { MODEL, aiError, client, guard } from "@/lib/ai-server";

export const maxDuration = 300;

const Answer = z.object({
  answer: z.string().describe("Reply to the student in short paragraphs or a short list. Plain text, no markdown headings."),
  replan: z
    .string()
    .nullable()
    .describe("If the student's message changes their schedule or priorities (illness, new event, moved deadline, wants more/less of a module), a one-sentence instruction for the planner; else null"),
});

export async function POST(request: Request) {
  const blocked = guard(request);
  if (blocked) return blocked;

  let body: {
    question?: string;
    now?: string;
    modules?: unknown;
    plan?: unknown;
    excerpts?: { doc: string; text: string }[];
    history?: { role: "user" | "assistant"; text: string }[];
  };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Bad request" }, { status: 400 });
  }
  const question = (body.question ?? "").slice(0, 4000);
  if (!question.trim()) return Response.json({ error: "Ask something" }, { status: 400 });

  const context = JSON.stringify({ now: body.now, modules: body.modules, currentPlan: body.plan }).slice(0, 200_000);
  const excerpts = (body.excerpts ?? [])
    .slice(0, 8)
    .map((e) => `<excerpt from="${String(e.doc).slice(0, 200)}">\n${String(e.text).slice(0, 4000)}\n</excerpt>`)
    .join("\n");
  const history = (body.history ?? []).slice(-6).map((t) => ({ role: t.role, content: String(t.text).slice(0, 4000) }));

  try {
    const response = await client().messages.parse({
      model: MODEL,
      max_tokens: 8000,
      output_config: { effort: "medium", format: zodOutputFormat(Answer) },
      system:
        "You are the student's personal tutor and study planner inside their app. They are catching up on a whole semester late, so be direct, practical and encouraging. " +
        "Explain course content clearly using the excerpts from their own slides when relevant, and say which file it came from. If the excerpts don't cover it, say so and explain from general knowledge. " +
        "For planning questions, use the module digests and current plan. Keep answers short enough to read on a phone.\n\n" +
        `<context>\n${context}\n</context>\n\n${excerpts ? `<excerpts>\n${excerpts}\n</excerpts>` : "No slide excerpts matched this question."}`,
      messages: [...history, { role: "user", content: question }],
    });
    if (response.stop_reason === "refusal" || !response.parsed_output) {
      return Response.json({ error: "Couldn't answer that one." }, { status: 502 });
    }
    return Response.json(response.parsed_output);
  } catch (err) {
    return aiError(err);
  }
}
