import Anthropic from "@anthropic-ai/sdk";
import { timingSafeEqual } from "node:crypto";

export const MODEL = "claude-opus-5-5";

/**
 * Every AI route checks this first. The app sends the passcode the user typed in Setup; it must match
 * APP_PASSCODE on the server, so a stranger who finds the link can't spend your API credit.
 */
export function guard(request: Request): Response | null {
  if (!process.env.ANTHROPIC_API_KEY) {
    return Response.json({ error: "The AI features aren't set up yet. Add ANTHROPIC_API_KEY in Vercel." }, { status: 501 });
  }
  const expected = process.env.APP_PASSCODE;
  if (!expected) {
    return Response.json({ error: "Add APP_PASSCODE in Vercel to turn on the AI features." }, { status: 501 });
  }
  const given = request.headers.get("x-compass-passcode") ?? "";
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return Response.json({ error: "Wrong passcode. Enter it in Setup, under AI features." }, { status: 401 });
  }
  return null;
}

export function aiError(err: unknown): Response {
  if (err instanceof Anthropic.RateLimitError) return Response.json({ error: "Too many requests right now. Try again in a minute." }, { status: 429 });
  if (err instanceof Anthropic.AuthenticationError) return Response.json({ error: "The API key in Vercel isn't valid." }, { status: 502 });
  if (err instanceof Anthropic.APIError) return Response.json({ error: `AI service error (${err.status ?? "network"}). Try again.` }, { status: 502 });
  console.error(err);
  return Response.json({ error: "Something went wrong" }, { status: 500 });
}

export function client() {
  return new Anthropic();
}
