import { useCallback, useEffect, useRef, useState } from "react";
import { store } from "./store";
import { MAX_RECORDING_MS, microphoneProblem, recordingType } from "./voice";

export type RecorderPhase = "idle" | "starting" | "recording" | "transcribing";

/** A recording shorter than this was a slip of the finger, and is not sent. */
const SHORTEST_MS = 300;

interface Live {
  stream: MediaStream;
  recorder: MediaRecorder;
  chunks: Blob[];
  startedAt: number;
  audio: AudioContext | null;
  timer: number;
  /** Whether the recording should be thrown away when it stops. */
  discard: boolean;
}

/**
 * Records the owner speaking and turns it into text through Catervas. The
 * microphone is held only while recording: it is let go when the recording
 * finishes, is cancelled, or the component using it goes away.
 */
export function useRecorder(onText: (text: string) => void): {
  phase: RecorderPhase;
  /** How loud the sound is right now, from 0 to 1, for the meter. */
  level: number;
  elapsedMs: number;
  problem: string | null;
  start: () => Promise<void>;
  /** Stop recording and turn what was said into text. */
  finish: () => void;
  /** Stop recording and throw it away. */
  cancel: () => void;
  dismiss: () => void;
} {
  const [phase, setPhase] = useState<RecorderPhase>("idle");
  const [level, setLevel] = useState(0);
  const [elapsedMs, setElapsed] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const live = useRef<Live | null>(null);
  const phaseRef = useRef<RecorderPhase>("idle");
  const textRef = useRef(onText);
  textRef.current = onText;

  const move = (next: RecorderPhase) => {
    phaseRef.current = next;
    setPhase(next);
  };

  const release = (current: Live) => {
    window.clearInterval(current.timer);
    for (const track of current.stream.getTracks()) track.stop();
    void current.audio?.close().catch(() => undefined);
    setLevel(0);
  };

  const stop = useCallback((discard: boolean) => {
    const current = live.current;
    if (!current) {
      // Asked to stop while the microphone was still being opened.
      if (phaseRef.current === "starting") move("idle");
      return;
    }
    current.discard = discard;
    if (current.recorder.state !== "inactive") current.recorder.stop();
  }, []);

  const start = useCallback(async () => {
    if (phaseRef.current !== "idle") return;
    setProblem(null);
    if (!window.isSecureContext) return setProblem(microphoneProblem("insecure"));
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      return setProblem(microphoneProblem("unsupported"));
    }
    move("starting");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch (error) {
      move("idle");
      return setProblem(microphoneProblem((error as DOMException).name));
    }
    // Let go at once if the person changed their mind while the browser asked.
    // (The phase may have been changed by a stop while waiting, which TypeScript cannot see.)
    if ((phaseRef.current as RecorderPhase) !== "starting") {
      for (const track of stream.getTracks()) track.stop();
      return;
    }
    const type = recordingType((candidate) => MediaRecorder.isTypeSupported(candidate));
    const recorder = new MediaRecorder(stream, type ? { mimeType: type } : undefined);

    // A meter, so the person can see they are being heard.
    let audio: AudioContext | null = null;
    let read: () => number = () => 0;
    try {
      audio = new AudioContext();
      const analyser = audio.createAnalyser();
      analyser.fftSize = 512;
      audio.createMediaStreamSource(stream).connect(analyser);
      const samples = new Uint8Array(analyser.fftSize);
      read = () => {
        analyser.getByteTimeDomainData(samples);
        let sum = 0;
        for (const sample of samples) sum += ((sample - 128) / 128) ** 2;
        return Math.min(1, Math.sqrt(sum / samples.length) * 8);
      };
    } catch {
      // Without a meter the recording still works.
    }

    const current: Live = {
      stream,
      recorder,
      chunks: [],
      startedAt: Date.now(),
      audio,
      discard: false,
      timer: window.setInterval(() => {
        const elapsed = Date.now() - current.startedAt;
        setElapsed(elapsed);
        setLevel(read());
        if (elapsed >= MAX_RECORDING_MS) stop(false);
      }, 80),
    };
    live.current = current;
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) current.chunks.push(event.data);
    };
    recorder.onstop = () => {
      release(current);
      live.current = null;
      const duration = Date.now() - current.startedAt;
      if (current.discard || duration < SHORTEST_MS) return move("idle");
      const blob = new Blob(current.chunks, { type: recorder.mimeType || type || "audio/webm" });
      move("transcribing");
      void store.transcribe(blob).then((result) => {
        move("idle");
        if ("error" in result) setProblem(result.error);
        else if (result.text === "") setProblem("No words were heard in that recording.");
        else textRef.current(result.text);
      });
    };
    setElapsed(0);
    recorder.start(250);
    move("recording");
  }, [stop]);

  // Never keep the microphone after the message box has gone.
  useEffect(
    () => () => {
      // If the browser is still asking for the microphone, this makes the
      // recording stop the moment permission arrives, instead of carrying on
      // with nothing on screen to show it.
      phaseRef.current = "idle";
      const current = live.current;
      if (!current) return;
      current.discard = true;
      current.recorder.onstop = null;
      if (current.recorder.state !== "inactive") current.recorder.stop();
      release(current);
      live.current = null;
    },
    [],
  );

  return {
    phase,
    level,
    elapsedMs,
    problem,
    start,
    finish: useCallback(() => stop(false), [stop]),
    cancel: useCallback(() => stop(true), [stop]),
    dismiss: useCallback(() => setProblem(null), []),
  };
}
