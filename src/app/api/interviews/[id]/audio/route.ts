import { retryOnce, transcribeAnswer } from "@/lib/ai";
import { fail, isResponse, json, loadInterview, requireOwner } from "@/lib/api";
import { listTurns, recordTranscription } from "@/lib/interviews";
import { putAudio } from "@/lib/storage";

export const maxDuration = 60;

const MAX_BYTES = 20 * 1024 * 1024;

/**
 * Stores an answer's audio and transcribes it verbatim.
 *
 * The browser calls this at the same moment as /next, so transcription for the
 * report runs in parallel with the interviewer's reply rather than delaying it.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await loadInterview(id);
  if (isResponse(ctx)) return ctx;
  const notOwner = requireOwner(ctx);
  if (notOwner) return notOwner;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("The audio upload could not be read.", 400);
  }

  const turnId = String(form.get("turnId") ?? "");
  const file = form.get("audio");
  if (!turnId || !(file instanceof Blob)) {
    return fail("The audio upload was incomplete.", 400);
  }
  if (file.size === 0) {
    return fail("No audio was captured for that answer.", 400, { reason: "empty_audio" });
  }
  if (file.size > MAX_BYTES) {
    return fail("That recording is too large to process.", 413);
  }

  const turns = await listTurns(id);
  const turn = turns.find((t) => t.id === turnId);
  if (!turn) return fail("That answer was not found.", 404);

  const mime = file.type || "audio/webm";
  const bytes = Buffer.from(await file.arrayBuffer());

  let audioKey: string | null = null;
  try {
    const stored = await putAudio(turn.id, bytes, mime);
    audioKey = stored.key;
  } catch {
    // Losing the audio file must not lose the answer: carry on and transcribe.
    audioKey = null;
  }

  try {
    const result = await retryOnce(() =>
      transcribeAnswer({
        step: "transcription",
        interviewId: id,
        turnId: turn.id,
        audio: bytes,
        mime,
      }),
    );
    const text = result.text.trim();
    await recordTranscription({
      turnId: turn.id,
      transcript: text,
      source: "whisper",
      status: text ? "done" : "empty",
      audioKey,
      audioMime: mime,
      audioBytes: bytes.length,
      wordTimings: result.words.slice(0, 2000),
    });
    return json({ status: text ? "done" : "empty", transcript: text });
  } catch (e) {
    await recordTranscription({
      turnId: turn.id,
      transcript: "",
      source: "whisper",
      status: "failed",
      audioKey,
      audioMime: mime,
      audioBytes: bytes.length,
      wordTimings: null,
    });
    return json({
      status: "failed",
      transcript: "",
      message: (e as Error).message,
    });
  }
}
