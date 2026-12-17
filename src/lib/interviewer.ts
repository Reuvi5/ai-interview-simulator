import { chatJson } from "./ai";

/**
 * The interviewer. One persona, balanced and businesslike (I1), behavioral
 * questions only (S1), English only.
 */

const PERSONA =
  "You are a single interviewer running a behavioral job interview. Your manner is " +
  "balanced and businesslike: polite, neutral, never flattering and never harsh. You " +
  "never give feedback, scores or coaching during the interview. You ask one question " +
  "at a time, in plain spoken American English, in at most 35 words. You never ask technical or " +
  "role-skill questions, only questions about past behavior and experience.";

export type QuestionPlan = { questions: string[] };

const PLAN_SCHEMA = {
  type: "object",
  properties: {
    questions: { type: "array", items: { type: "string" } },
  },
  required: ["questions"],
  additionalProperties: false,
} as const;

/**
 * Plans every main question before the interview starts, so the "Question 2 of 3"
 * counter means something and the interview cannot drift off behavioral ground.
 */
export async function planQuestions(args: {
  interviewId: string;
  targetRole: string | null;
  count: number;
}): Promise<string[]> {
  const roleLine = args.targetRole
    ? `The candidate is practicing for this role: "${args.targetRole}". Choose situations that ` +
      `someone in that role would plausibly have faced, and use its vocabulary, but keep every ` +
      `question behavioral rather than a test of role knowledge.`
    : "No target role was given, so keep the questions general.";

  const result = await chatJson<QuestionPlan>({
    step: "question_plan",
    interviewId: args.interviewId,
    system: PERSONA,
    user:
      `Write exactly ${args.count} behavioral interview questions, in the order you would ask them.\n\n` +
      `${roleLine}\n\n` +
      `Rules:\n` +
      `- The first question must be an easy opener about a concrete past situation.\n` +
      `- Cover ${args.count} different themes. Do not repeat a theme.\n` +
      `- Each question is one or two sentences, at most 35 words, and asks about a specific past event.\n` +
      `- Do not number them and do not add any preamble.\n` +
      `- Do not say "tell me about yourself" or ask about strengths and weaknesses.`,
    schemaName: "question_plan",
    schema: PLAN_SCHEMA as unknown as Record<string, unknown>,
    maxOutputTokens: 600,
  });

  const questions = (result.questions ?? [])
    .map((q) => q.trim())
    .filter(Boolean)
    .slice(0, args.count);

  if (questions.length < args.count) {
    throw new Error(`The interviewer planned ${questions.length} of ${args.count} questions`);
  }
  return questions;
}

export type NextMove =
  | { action: "follow_up"; question: string; refersTo: string }
  | { action: "move_on" };

const MOVE_SCHEMA = {
  type: "object",
  properties: {
    action: { type: "string", enum: ["follow_up", "move_on"] },
    question: { type: "string" },
    refers_to: { type: "string" },
  },
  required: ["action", "question", "refers_to"],
  additionalProperties: false,
} as const;

/**
 * I3: after each main answer the interviewer asks follow-ups that refer to
 * something specific the candidate said, up to the number the user chose.
 *
 * The count is enforced here rather than left to the model: with a limit of at
 * least one, the first follow-up is mandatory, any beyond the limit are
 * impossible, and the ones in between are the model's choice.
 */
export async function nextMove(args: {
  interviewId: string;
  turnId: string;
  targetRole: string | null;
  mainQuestion: string;
  exchanges: { question: string; answer: string }[];
  followUpsAsked: number;
  maxFollowups: number;
}): Promise<NextMove> {
  if (args.followUpsAsked >= args.maxFollowups) return { action: "move_on" };

  const mustFollowUp = args.followUpsAsked === 0;
  const transcript = args.exchanges
    .map((e, i) => `Q${i + 1}: ${e.question}\nA${i + 1}: ${e.answer}`)
    .join("\n\n");

  const result = await chatJson<{ action: string; question: string; refers_to: string }>({
    step: `follow_up_${args.followUpsAsked + 1}`,
    interviewId: args.interviewId,
    turnId: args.turnId,
    system: PERSONA,
    user:
      `Main question: ${args.mainQuestion}\n\n` +
      `What the candidate has said in this exchange so far:\n\n${transcript}\n\n` +
      (mustFollowUp
        ? `Ask one follow-up question. You must ask one.`
        : `Decide whether one more follow-up would get something the candidate has not yet ` +
          `given - a result, a number, their own specific action, or the reasoning behind a ` +
          `choice. If the exchange is already complete, move on.`) +
      `\n\nRules for a follow-up:\n` +
      `- It must quote or name something specific the candidate actually said: a person, a ` +
      `number, a decision, a tool, a moment. Put that exact wording in refers_to.\n` +
      `- One sentence, at most 30 words.\n` +
      `- Do not evaluate the answer, do not compliment it, do not summarize it back.\n` +
      `- Do not ask something the candidate has already answered.\n` +
      (mustFollowUp
        ? `- Set action to "follow_up".`
        : `- If you move on, set action to "move_on" and leave question and refers_to as empty strings.`),
    schemaName: "next_move",
    schema: MOVE_SCHEMA as unknown as Record<string, unknown>,
    maxOutputTokens: 300,
  });

  const question = (result.question ?? "").trim();
  if (result.action === "follow_up" && question) {
    return { action: "follow_up", question, refersTo: (result.refers_to ?? "").trim() };
  }
  if (mustFollowUp && question) {
    return { action: "follow_up", question, refersTo: (result.refers_to ?? "").trim() };
  }
  return { action: "move_on" };
}
