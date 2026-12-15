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
      "Click the padlock or microphone icon in your browser's address bar.",
      "Set Microphone to Allow for this site.",
      "Reload this page and run the check again.",
      "On a Mac, also check System Settings, Privacy & Security, Microphone and allow your browser.",
    ],
  },
  missing: {
    title: "No microphone was found",
    steps: [
      "Plug in a microphone or headset, or switch to a device that has one built in.",
      "If you are using Bluetooth earbuds, make sure they are connected.",
      "Then run the check again.",
    ],
  },
  inuse: {
    title: "The microphone is being used by something else",
    steps: [
      "Close any other call, recording or meeting app that may be holding the microphone.",
      "Then run the check again.",
    ],
  },
  insecure: {
    title: "This page is not secure",
    steps: [
      "A microphone only works on an https address.",
      "Open this site over https and try again.",
    ],
  },
  unsupported: {
    title: "This browser cannot record audio",
    steps: [
      "Use the current version of Chrome, Edge or Safari.",
      "Then run the check again.",
    ],
  },
  error: {
    title: "The microphone could not be opened",
    steps: [
      "Run the check again.",
      "If it keeps failing, reload the page, or try another browser.",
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
