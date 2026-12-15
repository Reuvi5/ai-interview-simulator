/**
 * Central place for environment configuration.
 *
 * Nothing in this file is imported by client components, so no value here can
 * leak into the browser bundle (P3).
 */

function str(name: string, fallback = ""): string {
  const v = process.env[name];
  return v === undefined || v === "" ? fallback : v;
}

function num(name: string, fallback: number): number {
  const v = Number(process.env[name]);
  return Number.isFinite(v) ? v : fallback;
}

function emailList(name: string): string[] {
  return str(name)
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export const env = {
  databaseUrl: str("DATABASE_URL"),
  openaiKey: str("OPENAI_API_KEY"),
  blobToken: str("BLOB_READ_WRITE_TOKEN"),

  chatModel: str("OPENAI_CHAT_MODEL", "gpt-4o-mini"),
  sttModel: str("OPENAI_STT_MODEL", "whisper-1"),
  ttsModel: str("OPENAI_TTS_MODEL", "gpt-4o-mini-tts"),
  ttsFallbackModel: str("OPENAI_TTS_FALLBACK_MODEL", "tts-1"),
  ttsVoice: str("OPENAI_TTS_VOICE", "alloy"),

  teamEmails: emailList("TEAM_EMAILS"),
  instructorEmails: emailList("INSTRUCTOR_EMAILS"),

  dailyCap: num("DAILY_INTERVIEW_CAP", 3),
  timezone: str("APP_TIMEZONE", "America/New_York"),
  dailyBudgetUsd: num("DAILY_GLOBAL_BUDGET_USD", 25),
};

/** Problems that would stop the app from working, for the health endpoint. */
export function configProblems(): string[] {
  const problems: string[] = [];
  if (!env.databaseUrl) problems.push("DATABASE_URL is not set");
  if (!env.openaiKey) problems.push("OPENAI_API_KEY is not set");
  if (!process.env.AUTH_SECRET) problems.push("AUTH_SECRET is not set");
  if (!process.env.AUTH_GOOGLE_ID) problems.push("AUTH_GOOGLE_ID is not set");
  if (!process.env.AUTH_GOOGLE_SECRET) problems.push("AUTH_GOOGLE_SECRET is not set");
  return problems;
}
