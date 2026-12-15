/**
 * Capability detection, run in the browser.
 *
 * The spec names Chrome, Edge and Safari as supported and asks for anything
 * else to be called out on the Setup screen. What actually decides whether an
 * interview can run is whether the browser can capture and record audio, so
 * that is what blocks the Start button. A browser outside the tested set gets
 * an advisory instead of a locked door, which keeps a capable browser such as
 * Firefox usable while still telling the user what to expect.
 */

export type BrowserName = "chrome" | "edge" | "safari" | "firefox" | "other";

export type Capabilities = {
  secureContext: boolean;
  getUserMedia: boolean;
  mediaRecorder: boolean;
  audioContext: boolean;
  liveTranscript: boolean;
  browser: BrowserName;
  tested: boolean;
  canRun: boolean;
  blockers: string[];
};

export function detectBrowser(): BrowserName {
  if (typeof navigator === "undefined") return "other";
  const ua = navigator.userAgent;
  if (/Edg\//.test(ua)) return "edge";
  if (/Firefox\/|FxiOS/.test(ua)) return "firefox";
  if (/Chrome\/|CriOS|Chromium/.test(ua)) return "chrome";
  if (/Safari\//.test(ua) && /Apple/.test(navigator.vendor ?? "")) return "safari";
  return "other";
}

export function detectCapabilities(): Capabilities {
  const hasWindow = typeof window !== "undefined";
  const secureContext = hasWindow ? window.isSecureContext : false;
  const getUserMedia = hasWindow && Boolean(navigator.mediaDevices?.getUserMedia);
  const mediaRecorder = hasWindow && typeof window.MediaRecorder !== "undefined";
  const audioContext =
    hasWindow &&
    (typeof window.AudioContext !== "undefined" ||
      typeof (window as { webkitAudioContext?: unknown }).webkitAudioContext !== "undefined");
  const liveTranscript =
    hasWindow && Boolean(window.SpeechRecognition ?? window.webkitSpeechRecognition);
  const browser = detectBrowser();

  const blockers: string[] = [];
  if (!secureContext) blockers.push("This page must be served over HTTPS to use a microphone.");
  if (!getUserMedia) blockers.push("This browser cannot give a page access to a microphone.");
  if (!mediaRecorder) blockers.push("This browser cannot record audio.");
  if (!audioContext) blockers.push("This browser cannot measure the microphone level.");

  return {
    secureContext,
    getUserMedia,
    mediaRecorder,
    audioContext,
    liveTranscript,
    browser,
    tested: browser === "chrome" || browser === "edge" || browser === "safari",
    canRun: blockers.length === 0,
    blockers,
  };
}

/** The best container this browser can actually record. */
export function pickRecorderMime(): string {
  if (typeof window === "undefined" || typeof window.MediaRecorder === "undefined") return "";
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/ogg;codecs=opus",
    "audio/mp4;codecs=mp4a.40.2",
    "audio/mp4",
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return "";
}

export function createRecognition(): SpeechRecognition | null {
  if (typeof window === "undefined") return null;
  const Ctor = window.SpeechRecognition ?? window.webkitSpeechRecognition;
  if (!Ctor) return null;
  const recognition = new Ctor();
  recognition.lang = "en-US";
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;
  return recognition;
}
