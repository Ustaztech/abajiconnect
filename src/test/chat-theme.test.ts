import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getChatBackground,
  getChatTheme,
  saveChatBackground,
  saveChatTheme,
} from "@/lib/chat-theme";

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

  it("saves a custom background for one account and chat", () => {
    const ownerId = crypto.randomUUID();
    const chatId = crypto.randomUUID();
    const background = {
      color: "#135e4a",
      imageDataUrl: "data:image/jpeg;base64,aGVsbG8=",
    };

    saveChatBackground(ownerId, chatId, background);

    expect(getChatBackground(ownerId, chatId)).toEqual(background);
    expect(getChatBackground(crypto.randomUUID(), chatId)).toEqual({
      color: "",
      imageDataUrl: "",
    });
  });

  it("rejects unsafe or invalid custom background values", () => {
    expect(() =>
      saveChatBackground(crypto.randomUUID(), crypto.randomUUID(), {
        color: "red",
        imageDataUrl: "",
      }),
    ).toThrow("Choose a valid background color.");
    expect(() =>
      saveChatBackground(crypto.randomUUID(), crypto.randomUUID(), {
        color: "",
        imageDataUrl: "https://example.com/image.jpg",
      }),
    ).toThrow("Choose a smaller JPEG background image.");
  });
});
