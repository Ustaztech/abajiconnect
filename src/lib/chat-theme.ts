export const CHAT_THEMES = [
  { id: "default", label: "Abaji", swatch: "bg-chat" },
  { id: "forest", label: "Abaji blue", swatch: "bg-blue-200" },
  { id: "ocean", label: "Ocean", swatch: "bg-sky-200" },
  { id: "sunset", label: "Sunset", swatch: "bg-amber-200" },
  { id: "midnight", label: "Midnight", swatch: "bg-slate-800" },
] as const;

export type ChatTheme = (typeof CHAT_THEMES)[number]["id"];

const THEME_IDS = new Set<string>(CHAT_THEMES.map(({ id }) => id));
const KEY_PREFIX = "abaji.chat-theme.v1:";

function keyFor(ownerId: string, chatId: string) {
  return `${KEY_PREFIX}${ownerId}:${chatId}`;
}

export function getChatTheme(ownerId: string, chatId: string): ChatTheme {
  if (!ownerId || !chatId || typeof window === "undefined") return "default";
  const saved = window.localStorage.getItem(keyFor(ownerId, chatId));
  return saved && THEME_IDS.has(saved) ? (saved as ChatTheme) : "default";
}

export function saveChatTheme(ownerId: string, chatId: string, theme: ChatTheme) {
  if (!ownerId || !chatId) throw new Error("Sign in to save this chat's theme.");
  if (typeof window === "undefined") throw new Error("Chat themes can only be saved in a browser.");
  try {
    window.localStorage.setItem(keyFor(ownerId, chatId), theme);
  } catch (error) {
    throw new Error("Could not save this chat theme on your device.", { cause: error });
  }
}
