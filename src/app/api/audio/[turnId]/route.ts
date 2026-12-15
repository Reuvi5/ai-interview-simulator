import { fail } from "@/lib/api";
import { currentUser } from "@/lib/auth";
import { getInterviewFor, getTurnWithOwner } from "@/lib/interviews";
import { getAudio } from "@/lib/storage";

/**
 * P2: answer audio is never addressed directly by a browser. It is served
 * here, and only to the owner, the team and the instructor.
 *
 * Range requests are honoured because Safari will not play audio without them.
 */
export async function GET(request: Request, { params }: { params: Promise<{ turnId: string }> }) {
  const { turnId } = await params;

  const user = await currentUser();
  if (!user) return fail("You are not signed in.", 401);

  const found = await getTurnWithOwner(turnId);
  if (!found?.turn.audioKey) return fail("That recording was not found.", 404);

  const interview = await getInterviewFor(found.interviewId, {
    accountId: user.accountId,
    email: user.email,
    role: user.role,
  });
  if (!interview) return fail("That recording was not found.", 404);

  const audio = await getAudio(found.turn.audioKey);
  if (!audio) return fail("That recording is no longer available.", 404);

  const total = audio.bytes.length;
  const mime = found.turn.audioMime ?? audio.mime ?? "audio/webm";
  const range = request.headers.get("range");
  const match = range ? /^bytes=(\d*)-(\d*)$/.exec(range.trim()) : null;

  if (match) {
    const start = match[1] ? Number(match[1]) : 0;
    const end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
    if (!Number.isFinite(start) || start > end || start >= total) {
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${total}` },
      });
    }
    const slice = audio.bytes.subarray(start, end + 1);
    return new Response(new Uint8Array(slice), {
      status: 206,
      headers: {
        "Content-Type": mime,
        "Content-Length": String(slice.length),
        "Content-Range": `bytes ${start}-${end}/${total}`,
        "Accept-Ranges": "bytes",
      },
    });
  }

  return new Response(new Uint8Array(audio.bytes), {
    headers: {
      "Content-Type": mime,
      "Content-Length": String(total),
      "Accept-Ranges": "bytes",
    },
  });
}
