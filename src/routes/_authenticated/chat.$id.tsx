import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowLeft, ImagePlus, Palette, SendHorizontal, Store } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  Avatar,
  DesktopSidebar,
  MobileNavigationButton,
  OfflineBanner,
} from "@/components/abaji/AppShell";
import { MessageBubble } from "@/components/abaji/MessageBubble";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { VoiceRecorder } from "@/components/abaji/VoiceRecorder";
import { supabase } from "@/integrations/supabase/client";
import { getSharedChat, useWorkspace } from "@/lib/community-store";
import { CHAT_THEMES, getChatTheme, saveChatTheme, type ChatTheme } from "@/lib/chat-theme";
import {
  compressImage,
  retryPendingMessages,
  sendMessage,
  useChatTyping,
  useMessageSyncError,
  useMessages,
} from "@/lib/chat-store";

export const Route = createFileRoute("/_authenticated/chat/$id")({
  loader: async ({ params }) => {
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (error) throw error;
    if (!user) throw notFound();
    const contact = await getSharedChat(user.id, params.id);
    if (!contact) throw notFound();
    return { contact, ownerId: user.id };
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: loaderData ? `${loaderData.contact.name} — Abaji Connect` : "Chat — Abaji Connect" },
      { name: "description", content: "A conversation with your Abaji Connect community." },
      { property: "og:title", content: "Abaji Connect chat" },
      { property: "og:description", content: "A conversation saved on this device." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  errorComponent: () => (
    <p className="p-6">This chat couldn’t load. Check your saved data and try again.</p>
  ),
  notFoundComponent: () => (
    <p className="p-6">
      Chat not found.{" "}
      <Link to="/chats" className="text-primary underline">
        Back to chats
      </Link>
    </p>
  ),
  component: ChatPage,
});

function ChatPage() {
  const { contact, ownerId } = Route.useLoaderData();
  const msgs = useMessages(ownerId, contact.id);
  const typing = useChatTyping(ownerId, contact.id);
  const syncError = useMessageSyncError(ownerId);
  const workspace = useWorkspace(ownerId);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [theme, setTheme] = useState<ChatTheme>(() => getChatTheme(ownerId, contact.id));
  const end = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const business = workspace.businesses.find((entry) => entry.contactId === contact.id);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [msgs.length]);

  useEffect(() => {
    setTheme(getChatTheme(ownerId, contact.id));
  }, [ownerId, contact.id]);

  const chooseTheme = (nextTheme: ChatTheme) => {
    try {
      saveChatTheme(ownerId, contact.id, nextTheme);
      setTheme(nextTheme);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save this chat theme.");
    }
  };

  const saveMessage = (body: Parameters<typeof sendMessage>[2]) => {
    setError("");
    try {
      sendMessage(ownerId, contact.id, body);
      return true;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save your message.");
      return false;
    }
  };
  const send = () => {
    const value = text.trim();
    if (!value) return;
    if (saveMessage({ type: "text", text: value.slice(0, 4000) })) setText("");
  };
  const onFile = async (selected?: File) => {
    if (!selected) return;
    if (!selected.type.startsWith("image/")) {
      setError("Choose an image file.");
      return;
    }
    if (selected.size > 10 * 1024 * 1024) {
      setError("Choose an image smaller than 10 MB.");
      return;
    }
    try {
      const dataUrl = await compressImage(selected);
      saveMessage({ type: "image", dataUrl });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not prepare this photo.");
    }
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-screen-xl bg-background md:border-x">
      <DesktopSidebar />
      <div
        data-chat-theme={theme}
        className="mx-auto flex h-dvh min-w-0 w-full max-w-5xl flex-col bg-chat md:flex-1"
      >
        <header className="bg-header text-header-foreground">
          <div className="flex h-16 items-center gap-3 px-2">
            <div className="md:hidden">
              <MobileNavigationButton />
            </div>
            <Link to="/chats" aria-label="Back to chats" className="rounded-full p-2">
              <ArrowLeft className="size-5" />
            </Link>
            <Avatar initials={contact.initials} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{contact.name}</p>
              <p className="text-xs opacity-80">
                {contact.kind} · {contact.ward}
              </p>
            </div>
            {business && (
              <Link
                to="/market/$id"
                params={{ id: business.id }}
                aria-label="View catalog"
                className="rounded-full p-2"
              >
                <Store className="size-5" />
              </Link>
            )}
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label="Choose chat theme"
                  className="rounded-full p-2 hover:bg-white/10"
                >
                  <Palette className="size-5" />
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-48 p-2">
                <p className="px-2 py-1 text-sm font-semibold">Chat theme</p>
                <div role="group" aria-label="Chat themes" className="space-y-1">
                  {CHAT_THEMES.map(({ id, label, swatch }) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={theme === id}
                      onClick={() => chooseTheme(id)}
                      className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-muted"
                    >
                      <span className={`size-5 rounded-full border ${swatch}`} aria-hidden />
                      <span className="flex-1 text-left">{label}</span>
                      {theme === id && <span className="text-primary">Selected</span>}
                    </button>
                  ))}
                </div>
              </PopoverContent>
            </Popover>
          </div>
          <p className="bg-header/80 px-4 pb-2 text-xs opacity-90">
            Messages sync through your Abaji Connect account. Unsent messages remain queued on this
            device.
          </p>
          <OfflineBanner />
          {typing.isTyping && (
            <p aria-live="polite" className="px-4 pb-2 text-xs text-muted-foreground">
              Someone is typing…
            </p>
          )}
          {syncError && (
            <div
              role="status"
              className="flex items-center justify-between gap-3 bg-destructive/10 px-4 py-2 text-xs"
            >
              <span>{syncError}</span>
              <button
                type="button"
                className="shrink-0 font-semibold underline"
                onClick={() => retryPendingMessages(ownerId, contact.id)}
              >
                Retry
              </button>
            </div>
          )}
        </header>
        <div
          className="flex-1 space-y-2 overflow-y-auto p-3"
          role="log"
          aria-live="polite"
          aria-label="Messages"
        >
          {msgs.length === 0 && (
            <p className="mx-auto mt-10 max-w-xs rounded-xl bg-card/80 p-4 text-center text-sm text-muted-foreground">
              Nothing here yet. Send a message to start the conversation.
            </p>
          )}
          {msgs.map((message) => (
            <MessageBubble key={message.id} m={message} />
          ))}
          <div ref={end} />
        </div>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            send();
          }}
          className="flex items-end gap-2 p-2"
        >
          <div className="flex flex-1 items-end gap-1 rounded-3xl bg-card px-2 py-1">
            <button
              type="button"
              onClick={() => file.current?.click()}
              aria-label="Share photo"
              className="p-2 text-muted-foreground"
            >
              <ImagePlus className="size-5" />
            </button>
            <input
              ref={file}
              type="file"
              accept="image/*"
              hidden
              onChange={(event) => {
                void onFile(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
            <textarea
              value={text}
              onChange={(event) => {
                const nextText = event.target.value;
                setText(nextText);
                if (nextText.trim()) typing.notifyTyping();
                else typing.stopTyping();
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  send();
                }
              }}
              rows={1}
              maxLength={4000}
              placeholder="Message"
              aria-label="Message"
              className="max-h-32 flex-1 resize-none bg-transparent py-2.5 outline-hidden"
            />
          </div>
          {text.trim() ? (
            <button
              type="submit"
              aria-label="Save message"
              className="grid size-12 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"
            >
              <SendHorizontal className="size-5" />
            </button>
          ) : (
            <VoiceRecorder onDone={(recording) => saveMessage({ type: "voice", ...recording })} />
          )}
        </form>
        {error && (
          <p role="alert" className="px-4 pb-3 text-sm text-destructive">
            {error}
          </p>
        )}
        {typing.error && (
          <p role="alert" className="px-4 pb-3 text-sm text-destructive">
            {typing.error}
          </p>
        )}
      </div>
    </div>
  );
}
