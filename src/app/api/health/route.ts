import { configProblems, env } from "@/lib/env";
import { rowsOf } from "@/lib/db";
import { json } from "@/lib/api";

/** A quick check that a fresh deployment is wired up. Reveals no secrets. */
export async function GET() {
  const problems = configProblems();
  let database = "unreachable";
  try {
    await rowsOf<{ ok: number }[]>((s) => s`SELECT 1 AS ok`);
    database = "ok";
  } catch (e) {
    database = `error: ${(e as Error).message.slice(0, 160)}`;
  }

  return json({
    ok: problems.length === 0 && database === "ok",
    problems,
    database,
    audioStorage: env.blobToken ? "vercel-blob" : "postgres",
    models: { chat: env.chatModel, speechToText: env.sttModel, textToSpeech: env.ttsModel },
    policy: {
      dailyInterviewCap: env.dailyCap,
      timezone: env.timezone,
      staffEmailsConfigured: env.teamEmails.length + env.instructorEmails.length,
    },
    time: new Date().toISOString(),
  });
}
