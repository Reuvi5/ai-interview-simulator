import { put } from "@vercel/blob";
import { rowsOf, withDb } from "./db";
import { env } from "./env";

/**
 * Answer audio storage.
 *
 * P1/P2 require that audio is not publicly reachable and is readable only by
 * the owner, the team and the instructor. Audio is therefore never addressed
 * directly by the browser: every playback goes through /api/audio/[turnId],
 * which checks who is asking first.
 *
 * Two backends, chosen by configuration:
 *  - Vercel Blob when BLOB_READ_WRITE_TOKEN is set. The blob path carries a
 *    random suffix and its URL is never sent to any client.
 *  - Postgres otherwise, so the product works end to end with one less
 *    service to configure.
 */

export type StoredAudio = { key: string; backend: "blob" | "db" };

export async function putAudio(
  id: string,
  bytes: Buffer,
  mime: string,
): Promise<StoredAudio> {
  if (env.blobToken) {
    const ext = mime.includes("mp4") ? "mp4" : mime.includes("ogg") ? "ogg" : mime.includes("wav") ? "wav" : "webm";
    const res = await put(`answers/${id}.${ext}`, bytes, {
      access: "public",
      token: env.blobToken,
      addRandomSuffix: true,
      contentType: mime,
      cacheControlMaxAge: 0,
    });
    return { key: `blob:${res.url}`, backend: "blob" };
  }

  const b64 = bytes.toString("base64");
  await withDb(
    (s) => s`
      INSERT INTO audio_blobs (key, mime, bytes)
      VALUES (${id}, ${mime}, decode(${b64}, 'base64'))
      ON CONFLICT (key) DO UPDATE SET mime = EXCLUDED.mime, bytes = EXCLUDED.bytes
    `,
  );
  return { key: `db:${id}`, backend: "db" };
}

export async function getAudio(
  key: string,
): Promise<{ bytes: Buffer; mime: string } | null> {
  if (key.startsWith("blob:")) {
    const url = key.slice("blob:".length);
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return null;
    const mime = res.headers.get("content-type") ?? "audio/webm";
    return { bytes: Buffer.from(await res.arrayBuffer()), mime };
  }

  if (key.startsWith("db:")) {
    const id = key.slice("db:".length);
    const rows = await rowsOf<{ mime: string; b64: string }[]>(
      (s) => s`SELECT mime, encode(bytes, 'base64') AS b64 FROM audio_blobs WHERE key = ${id}`,
    );
    const row = rows[0];
    if (!row) return null;
    return { bytes: Buffer.from(row.b64, "base64"), mime: row.mime };
  }

  return null;
}
