import { beforeEach, describe, expect, it, vi } from "vitest";
import { getChatTheme, saveChatTheme } from "@/lib/chat-theme";

beforeEach(() => {
  localStorage.clear();
});

describe("chat themes", () => {
  it("saves the selected theme for one account and conversation", () => {
    const ownerId = crypto.randomUUID();
    const chatId = crypto.randomUUID();

    saveChatTheme(ownerId, chatId, "ocean");

    expect(getChatTheme(ownerId, chatId)).toBe("ocean");
    expect(getChatTheme(ownerId, crypto.randomUUID())).toBe("default");
    expect(getChatTheme(crypto.randomUUID(), chatId)).toBe("default");
  });

  it("falls back to the default theme for invalid stored values", () => {
    const ownerId = crypto.randomUUID();
    const chatId = crypto.randomUUID();
    localStorage.setItem(`abaji.chat-theme.v1:${ownerId}:${chatId}`, "unknown");

    expect(getChatTheme(ownerId, chatId)).toBe("default");
  });

  it("reports when browser storage cannot save a theme", () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Storage full", "QuotaExceededError");
    });

    expect(() => saveChatTheme(crypto.randomUUID(), crypto.randomUUID(), "forest")).toThrow(
      "Could not save this chat theme on your device.",
    );

    setItem.mockRestore();
  });
});
