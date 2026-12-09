import { useEffect, useRef, useState } from "react";
import { Mic, Square, X } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Records a voice note with MediaRecorder and samples mic levels for a waveform. */
export function VoiceRecorder({
  onDone,
}: {
  onDone: (r: { durationSec: number; peaks: number[]; url: string }) => void;
}) {
  const [rec, setRec] = useState(false);
  const [secs, setSecs] = useState(0);
  const [peaks, setPeaks] = useState<number[]>([]);
  const [err, setErr] = useState("");
  const ctx = useRef<{
    mr: MediaRecorder;
    stream: MediaStream;
    ac: AudioContext;
    timer: number;
    raf: number;
    chunks: Blob[];
    start: number;
    cancel: boolean;
  } | null>(null);

  useEffect(() => () => stop(true), []);

  async function start() {
    setErr("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      const ac = new AudioContext();
      const an = ac.createAnalyser();
      an.fftSize = 256;
      ac.createMediaStreamSource(stream).connect(an);
      const buf = new Uint8Array(an.frequencyBinCount);
      const chunks: Blob[] = [];
      const c = { mr, stream, ac, chunks, start: Date.now(), cancel: false, timer: 0, raf: 0 };
      let last = 0;
      const tick = (t: number) => {
        if (t - last > 120) {
          an.getByteFrequencyData(buf);
          const avg = buf.reduce((a, b) => a + b, 0) / buf.length;
          setPeaks((p) => [...p.slice(-39), Math.min(1, avg / 90 + 0.08)]);
          last = t;
        }
        c.raf = requestAnimationFrame(tick);
      };
      c.raf = requestAnimationFrame(tick);
      c.timer = window.setInterval(() => setSecs(Math.round((Date.now() - c.start) / 1000)), 250);
      mr.ondataavailable = (e) => chunks.push(e.data);
      mr.onstop = () => {
        if (c.cancel) return;
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result !== "string") {
            setErr("Could not prepare this voice note for local storage.");
            return;
          }
          onDone({
            durationSec: Math.max(1, Math.round((Date.now() - c.start) / 1000)),
            peaks: peaksRef.current,
            url: reader.result,
          });
        };
        reader.onerror = () => setErr("Could not prepare this voice note for local storage.");
        reader.readAsDataURL(new Blob(chunks, { type: mr.mimeType || "audio/webm" }));
      };
      mr.start();
      ctx.current = c;
      setPeaks([]);
      setSecs(0);
      setRec(true);
    } catch {
      setErr("Microphone access was blocked.");
    }
  }
  const peaksRef = useRef<number[]>([]);
  peaksRef.current = peaks;

  function stop(cancel = false) {
    const c = ctx.current;
    if (!c) return;
    c.cancel = cancel;
    clearInterval(c.timer);
    cancelAnimationFrame(c.raf);
    if (c.mr.state !== "inactive") c.mr.stop();
    c.stream.getTracks().forEach((t) => t.stop());
    void c.ac.close();
    ctx.current = null;
    setRec(false);
  }

  if (!rec)
    return (
      <>
        <button
          type="button"
          onClick={start}
          aria-label="Record voice note"
          className="grid size-12 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"
        >
          <Mic className="size-5" />
        </button>
        {err && (
          <span role="alert" className="sr-only">
            {err}
          </span>
        )}
      </>
    );
  return (
    <div
      className="flex flex-1 items-center gap-2 rounded-full bg-card px-3 py-2"
      role="group"
      aria-label="Recording voice note"
    >
      <button
        type="button"
        onClick={() => stop(true)}
        aria-label="Cancel recording"
        className="text-destructive"
      >
        <X className="size-5" />
      </button>
      <span className="size-2 animate-pulse rounded-full bg-destructive" aria-hidden />
      <span className="w-10 text-sm tabular-nums">
        {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")}
      </span>
      <Waveform peaks={peaks} />
      <button
        type="button"
        onClick={() => stop(false)}
        aria-label="Send voice note"
        className="grid size-10 place-items-center rounded-full bg-primary text-primary-foreground"
      >
        <Square className="size-4" />
      </button>
    </div>
  );
}

export type StatusAudioType = "audio/webm" | "audio/ogg" | "audio/mp4";

export function StatusVoiceRecorder({
  disabled,
  onRecorded,
  onRecordingChange,
}: {
  disabled: boolean;
  onRecorded: (recording: { blob: Blob; mimeType: StatusAudioType; previewUrl: string }) => void;
  onRecordingChange: (recording: boolean) => void;
}) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState("");
  const context = useRef<{
    recorder: MediaRecorder;
    stream: MediaStream;
    chunks: Blob[];
    timer: number;
    bytes: number;
    cancelled: boolean;
    tooLarge: boolean;
  } | null>(null);
  const onRecordedRef = useRef(onRecorded);
  onRecordedRef.current = onRecorded;

  useEffect(
    () => () => {
      const current = context.current;
      if (!current) return;
      current.cancelled = true;
      window.clearInterval(current.timer);
      if (current.recorder.state !== "inactive") current.recorder.stop();
      current.stream.getTracks().forEach((track) => track.stop());
    },
    [],
  );

  const start = async () => {
    setError("");
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredTypes = [
        "audio/webm;codecs=opus",
        "audio/mp4",
        "audio/ogg;codecs=opus",
        "audio/webm",
      ];
      const mimeType = preferredTypes.find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const chunks: Blob[] = [];
      const current = {
        recorder,
        stream,
        chunks,
        timer: window.setInterval(() => setSeconds((value) => value + 1), 1000),
        bytes: 0,
        cancelled: false,
        tooLarge: false,
      };
      context.current = current;
      recorder.ondataavailable = (event) => {
        if (!event.data.size) return;
        chunks.push(event.data);
        current.bytes += event.data.size;
        if (current.bytes > 10 * 1024 * 1024 && recorder.state === "recording") {
          current.tooLarge = true;
          recorder.stop();
        }
      };
      recorder.onstop = () => {
        window.clearInterval(current.timer);
        current.stream.getTracks().forEach((track) => track.stop());
        if (context.current === current) context.current = null;
        if (current.cancelled) return;
        setRecording(false);
        onRecordingChange(false);
        if (current.tooLarge) {
          setError("Voice status must be smaller than 10 MB.");
          return;
        }
        const type = recorder.mimeType.split(";")[0]?.toLowerCase();
        if (type !== "audio/webm" && type !== "audio/ogg" && type !== "audio/mp4") {
          setError("This browser's recording format is not supported. Try another browser.");
          return;
        }
        const blob = new Blob(chunks, { type });
        if (!blob.size) {
          setError("The voice recording is empty. Please record it again.");
          return;
        }
        onRecordedRef.current({
          blob,
          mimeType: type,
          previewUrl: URL.createObjectURL(blob),
        });
      };
      recorder.start(1000);
      setSeconds(0);
      setRecording(true);
      onRecordingChange(true);
    } catch (reason) {
      stream?.getTracks().forEach((track) => track.stop());
      setError(reason instanceof Error ? reason.message : "Could not start microphone recording.");
    }
  };

  const stop = (cancelled = false) => {
    const current = context.current;
    if (!current) return;
    current.cancelled = cancelled;
    window.clearInterval(current.timer);
    if (cancelled) {
      setRecording(false);
      onRecordingChange(false);
    }
    if (current.recorder.state !== "inactive") current.recorder.stop();
  };

  return (
    <div className="flex items-center gap-2">
      {recording ? (
        <>
          <span className="text-sm tabular-nums" aria-label="Recording duration">
            {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
          </span>
          <Button
            type="button"
            variant="outline"
            onClick={() => stop(true)}
            aria-label="Cancel voice status recording"
          >
            <X className="size-4" />
            Cancel
          </Button>
          <Button type="button" onClick={() => stop()} aria-label="Finish voice status recording">
            <Square className="size-4" />
            Finish
          </Button>
        </>
      ) : (
        <Button type="button" variant="outline" disabled={disabled} onClick={() => void start()}>
          <Mic className="size-4" />
          Record voice
        </Button>
      )}
      {error && (
        <span role="alert" className="text-sm text-destructive">
          {error}
        </span>
      )}
    </div>
  );
}

export function Waveform({ peaks, className = "" }: { peaks: number[]; className?: string }) {
  return (
    <div className={`flex h-8 flex-1 items-center gap-[2px] ${className}`} aria-hidden>
      {peaks.map((p, i) => (
        <span
          key={i}
          className="w-[3px] rounded-full bg-current opacity-70"
          style={{ height: `${Math.round(p * 100)}%` }}
        />
      ))}
    </div>
  );
}
