import {
  AlertCircle,
  Check,
  CheckCheck,
  Clock,
  Copy,
  Download,
  Ellipsis,
  FileText,
  Pause,
  Pencil,
  Play,
  Reply as ReplyIcon,
  SmilePlus,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import { useRef, useState } from "react";
import {
  MESSAGE_REACTION_OPTIONS,
  type Message,
  type MessageReaction,
  type MessageReactionEmoji,
  type MsgStatus,
} from "@/lib/chat-store";
import { naira } from "@/lib/abaji-data";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Waveform } from "./VoiceRecorder";

const STATUS: Record<MsgStatus, { icon: typeof Check; label: string; cls: string }> = {
  saved: { icon: Check, label: "Saved on this device", cls: "" },
  pending: { icon: Clock, label: "Waiting to send", cls: "" },
  failed: { icon: AlertCircle, label: "Message failed to send", cls: "text-destructive" },
  sent: { icon: Check, label: "Sent", cls: "" },
  delivered: { icon: CheckCheck, label: "Delivered", cls: "" },
  read: { icon: CheckCheck, label: "Read", cls: "text-primary" },
};

export function shouldReplyToSwipe(deltaX: number, deltaY: number) {
  return deltaX >= 72 && Math.abs(deltaY) < 60;
}

export function MessageBubble({
  m,
  onReply,
  onCopy,
  onEdit,
  onDelete,
  reactions = [],
  currentUserId,
  onReact,
  reacting = false,
}: {
  m: Message;
  onReply?: (message: Message) => void;
  onCopy?: (message: Message) => void;
  onEdit?: (message: Message) => void;
  onDelete?: (message: Message) => void;
  reactions?: MessageReaction[];
  currentUserId?: string;
  onReact?: (message: Message, emoji: MessageReactionEmoji) => void;
  reacting?: boolean;
}) {
  const swipeStart = useRef<{ x: number; y: number } | null>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const S = STATUS[m.status];
  const time = new Date(m.at).toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" });
  const groupedReactions = MESSAGE_REACTION_OPTIONS.flatMap(({ emoji, label }) => {
    const users = reactions.filter((reaction) => reaction.emoji === emoji);
    return users.length ? [{ emoji, label, users }] : [];
  });
  const resetSwipe = () => {
    swipeStart.current = null;
    if (bubble.current) bubble.current.style.transform = "";
  };
  return (
    <div
      className={`flex ${m.mine ? "justify-end" : "justify-start"}`}
      onPointerDown={(event) => {
        if (!onReply || !(event.target instanceof Element)) return;
        if (event.target.closest("button,a,input,video,audio")) return;
        swipeStart.current = { x: event.clientX, y: event.clientY };
      }}
      onPointerMove={(event) => {
        const start = swipeStart.current;
        if (!start || !bubble.current) return;
        const deltaX = event.clientX - start.x;
        const deltaY = event.clientY - start.y;
        if (deltaX > 0 && Math.abs(deltaX) > Math.abs(deltaY)) {
          bubble.current.style.transform = `translateX(${Math.min(deltaX, 88)}px)`;
        }
      }}
      onPointerUp={(event) => {
        const start = swipeStart.current;
        if (start && shouldReplyToSwipe(event.clientX - start.x, event.clientY - start.y)) {
          onReply?.(m);
        }
        resetSwipe();
      }}
      onPointerCancel={resetSwipe}
      style={{ touchAction: "pan-y" }}
    >
      <div
        ref={bubble}
        className={`max-w-[80%] rounded-2xl px-3 py-2 shadow-xs ${m.mine ? "rounded-br-sm bg-bubble-out text-bubble-out-foreground" : "rounded-bl-sm bg-bubble-in text-bubble-in-foreground"}`}
        style={{ transition: "transform 160ms ease" }}
      >
        {m.body.replyTo && (
          <div className="mb-2 rounded-lg border-l-2 border-primary bg-background/30 px-2 py-1 text-xs">
            <p className="font-semibold text-primary">{m.body.replyTo.senderLabel}</p>
            <p className="line-clamp-2 break-words opacity-80">{m.body.replyTo.preview}</p>
          </div>
        )}
        <Body m={m} />
        {groupedReactions.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {groupedReactions.map(({ emoji, label, users }) => {
              const selected = users.some((reaction) => reaction.userId === currentUserId);
              return (
                <button
                  key={emoji}
                  type="button"
                  aria-label={`${label}, ${users.length} reaction${users.length === 1 ? "" : "s"}`}
                  aria-pressed={selected}
                  disabled={!onReact || reacting}
                  onClick={() => onReact?.(m, emoji)}
                  className={`rounded-full border px-2 py-0.5 text-xs disabled:cursor-default ${selected ? "border-primary bg-primary/10" : "border-border bg-background/50"}`}
                >
                  {emoji} {users.length}
                </button>
              );
            })}
          </div>
        )}
        <div className="mt-1 flex items-center justify-end gap-1 text-[11px] opacity-70">
          {m.edited && <span className="mr-1 italic">edited</span>}
          <time>{time}</time>
          {m.mine && <S.icon className={`size-3.5 ${S.cls}`} aria-label={S.label} />}
          {onCopy && m.body.type === "text" && (
            <button
              type="button"
              onClick={() => onCopy(m)}
              aria-label="Copy message"
              className="ml-1 grid size-6 place-items-center rounded-full hover:bg-background/40 focus-visible:outline-2 focus-visible:outline-offset-1"
            >
              <Copy className="size-3.5" aria-hidden />
            </button>
          )}
          {onReply && (
            <button
              type="button"
              onClick={() => onReply(m)}
              aria-label={m.mine ? "Reply to your message" : "Reply to message"}
              className="ml-1 grid size-6 place-items-center rounded-full hover:bg-background/40 focus-visible:outline-2 focus-visible:outline-offset-1"
            >
              <ReplyIcon className="size-3.5" aria-hidden />
            </button>
          )}
          {onReact && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="React to message"
                  disabled={reacting}
                  className="ml-1 grid size-6 place-items-center rounded-full hover:bg-background/40 focus-visible:outline-2 focus-visible:outline-offset-1 disabled:opacity-50"
                >
                  <SmilePlus className="size-3.5" aria-hidden />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align={m.mine ? "end" : "start"}>
                {MESSAGE_REACTION_OPTIONS.map(({ emoji, label }) => (
                  <DropdownMenuItem key={emoji} onSelect={() => onReact(m, emoji)}>
                    <span aria-hidden>{emoji}</span>
                    {label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {(onEdit || onDelete) && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="More message actions"
                  className="ml-1 grid size-6 place-items-center rounded-full hover:bg-background/40 focus-visible:outline-2 focus-visible:outline-offset-1"
                >
                  <Ellipsis className="size-4" aria-hidden />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {onEdit && (
                  <DropdownMenuItem onSelect={() => onEdit(m)}>
                    <Pencil aria-hidden />
                    Edit
                  </DropdownMenuItem>
                )}
                {onDelete && (
                  <DropdownMenuItem
                    onSelect={() => onDelete(m)}
                    className="text-destructive focus:text-destructive"
                  >
                    <Trash2 aria-hidden />
                    Delete
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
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
  if (b.type === "video")
    return b.url ? (
      <figure className="max-w-64">
        <video
          src={b.url}
          controls
          playsInline
          preload="metadata"
          className="max-h-72 w-full rounded-lg bg-black"
          aria-label={`Video: ${b.name}`}
        />
        <figcaption className="mt-1 truncate text-xs text-muted-foreground">{b.name}</figcaption>
      </figure>
    ) : (
      <p>Video unavailable</p>
    );
  if (b.type === "document")
    return (
      <div className="flex w-64 max-w-full items-center gap-3 rounded-lg border bg-card p-3 text-card-foreground">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
          <FileText className="size-5" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{b.name}</span>
          <span className="text-xs text-muted-foreground">PDF document</span>
        </span>
        {b.url ? (
          <a
            href={b.url}
            target="_blank"
            rel="noopener noreferrer"
            download={b.name}
            aria-label={`Download ${b.name}`}
            className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-muted"
          >
            <Download className="size-4" aria-hidden />
          </a>
        ) : (
          <span className="text-xs text-muted-foreground">Unavailable</span>
        )}
      </div>
    );
  return (
    <div className="w-60 overflow-hidden rounded-lg border bg-card text-card-foreground">
      <div className="flex items-center gap-2 bg-primary/10 px-3 py-2 text-xs font-semibold text-primary">
        <ShoppingBag className="size-4" aria-hidden />
        Product question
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
