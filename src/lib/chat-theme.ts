export const CHAT_THEMES = [
  { id: "default", label: "Abaji", swatch: "bg-chat" },
  { id: "forest", label: "Abaji blue", swatch: "bg-blue-200" },
  { id: "ocean", label: "Ocean", swatch: "bg-sky-200" },
  { id: "sunset", label: "Sunset", swatch: "bg-amber-200" },
  { id: "midnight", label: "Midnight", swatch: "bg-slate-800" },
] as const;

export type ChatTheme = (typeof CHAT_THEMES)[number]["id"];
export type ChatBackgroundSettings = {
  color: string;
  imageDataUrl: string;
};

const THEME_IDS = new Set<string>(CHAT_THEMES.map(({ id }) => id));
const KEY_PREFIX = "abaji.chat-theme.v1:";
const BACKGROUND_KEY_PREFIX = "abaji.chat-background.v1:";
const DEFAULT_BACKGROUND: ChatBackgroundSettings = { color: "", imageDataUrl: "" };
const MAX_BACKGROUND_IMAGE_CHARS = 850_000;

function isHexColor(value: string) {
  return /^#[0-9a-f]{6}$/i.test(value);
}

function isBackgroundImage(value: string) {
  return (
    value.length <= MAX_BACKGROUND_IMAGE_CHARS &&
    /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value)
  );
}

function keyFor(ownerId: string, chatId: string) {
  return `${KEY_PREFIX}${ownerId}:${chatId}`;
}

function backgroundKeyFor(ownerId: string, chatId: string) {
  return `${BACKGROUND_KEY_PREFIX}${ownerId}:${chatId}`;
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

export function getChatBackground(ownerId: string, chatId: string): ChatBackgroundSettings {
  if (!ownerId || !chatId || typeof window === "undefined") return DEFAULT_BACKGROUND;
  const saved = window.localStorage.getItem(backgroundKeyFor(ownerId, chatId));
  if (!saved) return DEFAULT_BACKGROUND;
  try {
    const parsed: unknown = JSON.parse(saved);
    if (!parsed || typeof parsed !== "object") return DEFAULT_BACKGROUND;
    const { color, imageDataUrl } = parsed as Record<string, unknown>;
    return {
      color: typeof color === "string" && isHexColor(color) ? color : "",
      imageDataUrl:
        typeof imageDataUrl === "string" && isBackgroundImage(imageDataUrl) ? imageDataUrl : "",
    };
  } catch {
    return DEFAULT_BACKGROUND;
  }
}

export function saveChatBackground(
  ownerId: string,
  chatId: string,
  settings: ChatBackgroundSettings,
) {
  if (!ownerId || !chatId) throw new Error("Sign in to save this chat background.");
  if (typeof window === "undefined") {
    throw new Error("Chat backgrounds can only be saved in a browser.");
  }
  if (settings.color && !isHexColor(settings.color)) {
    throw new Error("Choose a valid background color.");
  }
  if (settings.imageDataUrl && !isBackgroundImage(settings.imageDataUrl)) {
    throw new Error("Choose a smaller JPEG background image.");
  }
  try {
    const key = backgroundKeyFor(ownerId, chatId);
    if (!settings.color && !settings.imageDataUrl) {
      window.localStorage.removeItem(key);
      return;
    }
    window.localStorage.setItem(key, JSON.stringify(settings));
  } catch (error) {
    throw new Error("Could not save this chat background on your device.", { cause: error });
  }
}
