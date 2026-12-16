/** Microphone capture, level metering and recording. Browser only. */

export type MicProblem = "denied" | "missing" | "inuse" | "insecure" | "unsupported" | "error";

export class MicError extends Error {
  problem: MicProblem;
  constructor(problem: MicProblem, message: string) {
    super(message);
    this.name = "MicError";
    this.problem = problem;
  }
}

export const MIC_HELP: Record<MicProblem, { title: string; steps: string[] }> = {
  denied: {
    title: "Microphone access is blocked",
    steps: [
      "Click the lock or microphone icon in your browser's address bar.",
      "Allow microphone access for this site.",
      "Reload the page and test again.",
      "On a Mac, also check System Settings > Privacy & Security > Microphone and make sure your browser is allowed.",
    ],
  },
  missing: {
    title: "No microphone found",
    steps: [
      "Plug in a microphone or headset, or use a device with a built-in mic.",
      "If you're using Bluetooth earbuds, make sure they're connected.",
      "Then test again.",
    ],
  },
  inuse: {
    title: "Your microphone is being used by another app",
    steps: [
      "Close any other apps that might be using it, like Zoom, Teams, or a recording app.",
      "Then test again.",
    ],
  },
  insecure: {
    title: "This page isn't secure",
    steps: [
      "Browsers only allow microphone access on https pages.",
      "Open this site using https and try again.",
    ],
  },
  unsupported: {
    title: "This browser can't record audio",
    steps: [
      "Use the latest version of Chrome, Edge, or Safari.",
      "Then test again.",
    ],
  },
  error: {
    title: "Couldn't access your microphone",
    steps: [
      "Try testing again.",
      "If it keeps failing, reload the page or try a different browser.",
    ],
  },
};

function classify(e: unknown): MicProblem {
  const name = (e as { name?: string } | null)?.name ?? "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError") return "denied";
  if (name === "NotFoundError" || name === "DevicesNotFoundError") return "missing";
  if (name === "NotReadableError" || name === "TrackStartError") return "inuse";
  if (name === "SecurityError") return "insecure";
  return "error";
}

export type Mic = {
  stream: MediaStream;
  deviceLabel: string;
  /** Current loudness, roughly 0 to 1. */
  level: () => number;
  close: () => void;
};

type AudioContextCtor = typeof AudioContext;

export async function openMic(): Promise<Mic> {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    throw new MicError("unsupported", "This browser cannot open a microphone.");
  }
  if (!window.isSecureContext) {
    throw new MicError("insecure", "A microphone needs an https page.");
  }

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
      },
    });
  } catch (e) {
    throw new MicError(classify(e), (e as Error).message);
  }

  const Ctor: AudioContextCtor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext: AudioContextCtor }).webkitAudioContext;
  const context = new Ctor();
  if (context.state === "suspended") {
    await context.resume().catch(() => undefined);
  }

  const source = context.createMediaStreamSource(stream);
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  analyser.smoothingTimeConstant = 0.6;
  source.connect(analyser);

  const samples = new Uint8Array(analyser.fftSize);
  const track = stream.getAudioTracks()[0];

  return {
    stream,
    deviceLabel: track?.label?.trim() || "System default",
    level() {
      analyser.getByteTimeDomainData(samples);
      let sum = 0;
      for (let i = 0; i < samples.length; i += 1) {
        const v = (samples[i] - 128) / 128;
        sum += v * v;
      }
      // Scaled so ordinary speech lands around 0.3 to 0.8.
      return Math.min(1, Math.sqrt(sum / samples.length) * 6);
    },
    close() {
      try {
        source.disconnect();
        analyser.disconnect();
      } catch {
        /* already torn down */
      }
      void context.close().catch(() => undefined);
      for (const t of stream.getTracks()) t.stop();
    },
  };
}

export type Recorder = {
  stop: () => Promise<{ blob: Blob; mime: string }>;
  cancel: () => void;
  mime: string;
};

/** Records a single answer and hands back one blob. */
export function startRecording(stream: MediaStream, mime: string): Recorder {
  const chunks: Blob[] = [];
  const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
  const actualMime = recorder.mimeType || mime || "audio/webm";

  recorder.ondataavailable = (event) => {
    if (event.data && event.data.size > 0) chunks.push(event.data);
  };
  // A timeslice means a crash or a closed tab still leaves usable chunks.
  recorder.start(1000);

  let settled = false;

  return {
    mime: actualMime,
    stop() {
      return new Promise((resolve) => {
        if (settled) {
          resolve({ blob: new Blob(chunks, { type: actualMime }), mime: actualMime });
          return;
        }
        settled = true;
        recorder.onstop = () =>
          resolve({ blob: new Blob(chunks, { type: actualMime }), mime: actualMime });
        try {
          recorder.stop();
        } catch {
          resolve({ blob: new Blob(chunks, { type: actualMime }), mime: actualMime });
        }
      });
    },
    cancel() {
      settled = true;
      try {
        recorder.stop();
      } catch {
        /* nothing to stop */
      }
    },
  };
}
