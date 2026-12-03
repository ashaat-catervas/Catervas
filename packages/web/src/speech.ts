import { useCallback, useEffect, useRef, useState } from "react";
import { useRecorder, type RecorderPhase } from "./recorder";
import { useCatervas } from "./store";
import { joinResults, MAX_RECORDING_MS, microphoneProblem, speechProblem } from "./voice";

/** What a message box hears from voice typing, whichever way the words are made. */
export interface VoiceHandlers {
  /** Listening began: the moment to remember where the words should go. */
  onStart?: () => void;
  /** The words heard so far, while the person is still speaking. Only the browser's own recognition sends these. */
  onLive?: (text: string) => void;
  /** The finished words. */
  onText: (text: string) => void;
  /** The person threw the recording away. */
  onCancel?: () => void;
}

export interface VoiceInput {
  phase: RecorderPhase;
  level: number;
  /** Whether `level` means anything; the browser's own recognition gives no sound level. */
  metered: boolean;
  /** Whether the words appear while the person speaks. */
  live: boolean;
  elapsedMs: number;
  problem: string | null;
  start: () => Promise<void>;
  finish: () => void;
  cancel: () => void;
  dismiss: () => void;
}

// The parts of the browser's speech recognition Catervas uses. It is not in every
// browser, and Chrome and Safari still name it webkitSpeechRecognition.
interface Recognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onstart: (() => void) | null;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognitionClass = new () => Recognition;

function recognitionClass(): RecognitionClass | undefined {
  const found = window as unknown as { SpeechRecognition?: RecognitionClass; webkitSpeechRecognition?: RecognitionClass };
  return found.SpeechRecognition ?? found.webkitSpeechRecognition;
}

/**
 * Voice typing through the browser's own speech recognition: free, with no key
 * and nothing for Catervas to do, and the words appear while the person speaks.
 */
export function useBrowserSpeech(handlers: VoiceHandlers, language: string): VoiceInput {
  const [phase, setPhase] = useState<RecorderPhase>("idle");
  const [elapsedMs, setElapsed] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const recognition = useRef<Recognition | null>(null);
  // Set while the browser asks for the microphone, and whether stopping was asked for meanwhile.
  const asking = useRef(false);
  const stopAsked = useRef(false);
  const gone = useRef(false);
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  const start = useCallback(async () => {
    if (recognition.current || asking.current) return;
    setProblem(null);
    const Class = recognitionClass();
    if (!Class) return setProblem(speechProblem("unsupported"));
    if (!window.isSecureContext) return setProblem(microphoneProblem("insecure"));

    // Ask for the microphone first, so that the browser's question is answered
    // before Catervas starts waiting for its recognition to begin.
    if (navigator.mediaDevices?.getUserMedia) {
      asking.current = true;
      stopAsked.current = false;
      setPhase("starting");
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        for (const track of stream.getTracks()) track.stop();
      } catch (error) {
        asking.current = false;
        setPhase("idle");
        return setProblem(microphoneProblem((error as DOMException).name));
      } finally {
        asking.current = false;
      }
      if (gone.current) return;
      if (stopAsked.current) return setPhase("idle");
    }

    const current = new Class();
    current.continuous = true;
    current.interimResults = true;
    current.lang = language || navigator.language;
    let heard = "";
    let thrownAway = false;
    let failed = false;
    let began = false;
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      const elapsed = Date.now() - startedAt;
      setElapsed(elapsed);
      if (elapsed >= MAX_RECORDING_MS) current.stop();
    }, 200);

    current.onstart = () => {
      began = true;
      setPhase("recording");
    };
    current.onresult = (event) => {
      const pieces = Array.from(event.results, (result) => ({
        transcript: result[0]?.transcript ?? "",
        isFinal: result.isFinal,
      }));
      heard = joinResults(pieces).text;
      handlersRef.current.onLive?.(heard);
    };
    current.onerror = (event) => {
      if (event.error === "aborted") return;
      failed = true;
      const message = speechProblem(event.error);
      if (message) setProblem(message);
    };
    current.onend = () => {
      window.clearInterval(timer);
      window.clearTimeout(watchdog);
      recognition.current = null;
      setPhase("idle");
      if (thrownAway) return handlersRef.current.onCancel?.();
      if (heard !== "") return handlersRef.current.onText(heard);
      // Nothing heard: put the message box back as it was.
      handlersRef.current.onCancel?.();
      // Ending without ever starting, and without an error, means the browser has no working recognition.
      if (!failed) setProblem(speechProblem(began ? "no-speech" : "did-not-start"));
    };
    (current as Recognition & { throwAway?: () => void }).throwAway = () => {
      thrownAway = true;
      current.abort();
    };

    recognition.current = current;
    setElapsed(0);
    setPhase("starting");
    handlersRef.current.onStart?.();
    // Some browsers, such as Chromium without Google's speech service, accept
    // start() and then never begin and never end. Give up after a few seconds.
    const watchdog = window.setTimeout(() => {
      if (!began) current.abort();
    }, 3000);
    try {
      current.start();
    } catch {
      window.clearTimeout(watchdog);
      window.clearInterval(timer);
      recognition.current = null;
      setPhase("idle");
      setProblem(speechProblem("unknown"));
    }
  }, [language]);

  // Stop listening when the message box goes away, without touching it.
  useEffect(
    () => () => {
      gone.current = true;
      const current = recognition.current;
      if (!current) return;
      current.onend = null;
      current.onresult = null;
      current.abort();
      recognition.current = null;
    },
    [],
  );

  return {
    phase,
    level: 0,
    metered: false,
    live: true,
    elapsedMs,
    problem,
    start,
    finish: useCallback(() => {
      if (asking.current) stopAsked.current = true;
      recognition.current?.stop();
    }, []),
    cancel: useCallback(() => {
      if (asking.current) stopAsked.current = true;
      const current = recognition.current as (Recognition & { throwAway?: () => void }) | null;
      current?.throwAway?.();
    }, []),
    dismiss: useCallback(() => setProblem(null), []),
  };
}

/**
 * Voice typing the way the owner chose on the Voice typing page: the browser's
 * own recognition by default, or a recording sent through Catervas to a speech service.
 */
export function useVoiceInput(handlers: VoiceHandlers): VoiceInput {
  const voice = useCatervas().voice;
  const service = voice?.service ?? "browser";
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;
  const speech = useBrowserSpeech(handlers, voice?.language ?? "");
  const recorder = useRecorder((text) => handlersRef.current.onText(text));
  if (service === "browser") return speech;
  return { ...recorder, metered: true, live: false };
}
