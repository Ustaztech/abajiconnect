import { AlertCircle, Check, CheckCheck, Clock, Play, Pause, ShoppingBag } from "lucide-react";
import { useRef, useState } from "react";
import type { Message, MsgStatus } from "@/lib/chat-store";
import { naira } from "@/lib/abaji-data";
import { Waveform } from "./VoiceRecorder";

const STATUS: Record<MsgStatus, { icon: typeof Check; label: string; cls: string }> = {
  saved: { icon: Check, label: "Saved on this device", cls: "" },
  pending: { icon: Clock, label: "Waiting to send", cls: "" },
  failed: { icon: AlertCircle, label: "Message failed to send", cls: "text-destructive" },
  sent: { icon: Check, label: "Sent", cls: "" },
  delivered: { icon: CheckCheck, label: "Delivered", cls: "" },
  read: { icon: CheckCheck, label: "Read", cls: "text-primary" },
};

export function MessageBubble({ m }: { m: Message }) {
  const S = STATUS[m.status];
  const time = new Date(m.at).toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" });
  return (
    <div className={`flex ${m.mine ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[80%] rounded-2xl px-3 py-2 shadow-xs ${m.mine ? "rounded-br-sm bg-bubble-out text-bubble-out-foreground" : "rounded-bl-sm bg-bubble-in text-bubble-in-foreground"}`}
      >
        <Body m={m} />
        <div className="mt-1 flex items-center justify-end gap-1 text-[11px] opacity-70">
          <time>{time}</time>
          {m.mine && <S.icon className={`size-3.5 ${S.cls}`} aria-label={S.label} />}
        </div>
      </div>
    </div>
  );
}

function Body({ m }: { m: Message }) {
  const b = m.body;
  if (b.type === "text") return <p className="whitespace-pre-wrap break-words">{b.text}</p>;
  if (b.type === "image" && (b.url || b.dataUrl))
    return (
      <img
        src={b.url ?? b.dataUrl}
        alt={b.caption ?? "Shared photo"}
        loading="lazy"
        className="max-h-72 rounded-lg"
      />
    );
  if (b.type === "image") return <p>Photo unavailable</p>;
  if (b.type === "voice")
    return <VoicePlayer {...(b.url ? { url: b.url } : {})} peaks={b.peaks} dur={b.durationSec} />;
  return (
    <div className="w-60 overflow-hidden rounded-lg border bg-card text-card-foreground">
      <div className="flex items-center gap-2 bg-primary/10 px-3 py-2 text-xs font-semibold text-primary">
        <ShoppingBag className="size-4" aria-hidden />
        Order enquiry
      </div>
      <div className="p-3">
        <p className="font-semibold">{b.name}</p>
        <p className="text-sm text-muted-foreground">
          {b.qty} × {naira(b.price)} / {b.unit}
        </p>
        <p className="mt-1 font-bold text-primary">{naira(b.qty * b.price)}</p>
      </div>
    </div>
  );
}

function VoicePlayer({ url, peaks, dur }: { url?: string; peaks: number[]; dur: number }) {
  const ref = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const toggle = () => {
    const a = ref.current;
    if (!a) return;
    if (a.paused) {
      void a.play();
    } else a.pause();
  };
  return (
    <div className="flex w-56 items-center gap-2">
      <button
        type="button"
        onClick={toggle}
        disabled={!url}
        aria-label={playing ? "Pause voice note" : "Play voice note"}
        className="grid size-9 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-50"
      >
        {playing ? <Pause className="size-4" /> : <Play className="size-4" />}
      </button>
      <Waveform peaks={peaks.length ? peaks : [0.3, 0.6, 0.4]} />
      <span className="text-xs tabular-nums">0:{String(dur).padStart(2, "0")}</span>
      {url && (
        <audio
          ref={ref}
          src={url}
          preload="none"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
        />
      )}
    </div>
  );
}
