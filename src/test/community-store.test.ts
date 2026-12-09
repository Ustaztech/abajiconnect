import { beforeEach, describe, expect, it, vi } from "vitest";
import { WARDS } from "@/lib/abaji-data";
const { insertStatus, selectStatus, singleStatus, upsertMessage, uploadMedia } = vi.hoisted(() => {
  const singleStatus = vi.fn();
  const selectStatus = vi.fn(() => ({ single: singleStatus }));
  return {
    insertStatus: vi.fn((_row: Record<string, unknown>) => ({ select: selectStatus })),
    selectStatus,
    singleStatus,
    upsertMessage: vi.fn(),
    uploadMedia: vi.fn(),
  };
});
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: vi.fn((table: string) =>
      table === "status_updates" ? { insert: insertStatus } : { upsert: upsertMessage },
    ),
    storage: {
      from: vi.fn(() => ({ upload: uploadMedia })),
    },
  },
}));
import {
  addCatalogItem,
  createBusiness,
  createChat,
  createSharedUpdate,
  createUpdate,
  getWorkspace,
} from "@/lib/community-store";
import { getAllMessages, sendMessage } from "@/lib/chat-store";

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  Object.defineProperty(window.navigator, "onLine", { configurable: true, value: true });
  vi.unstubAllGlobals();
});

describe("local workspace", () => {
  it("starts empty and keeps records isolated by account", () => {
    const firstAccount = crypto.randomUUID();
    const secondAccount = crypto.randomUUID();

    expect(getWorkspace(firstAccount)).toEqual({
      chats: [],
      businesses: [],
      artisans: [],
      updates: [],
      emergencyContacts: [],
    });

    createChat(firstAccount, {
      name: "Local contact",
      email: "contact@example.com",
      kind: "person",
      ward: WARDS[0],
    });

    expect(getWorkspace(firstAccount).chats).toHaveLength(1);
    expect(localStorage.getItem(`abaji.workspace.v1:${firstAccount}`)).not.toBeNull();
    expect(getWorkspace(secondAccount)).toEqual({
      chats: [],
      businesses: [],
      artisans: [],
      updates: [],
      emergencyContacts: [],
    });
  });

  it("creates a business chat and stores status updates locally", () => {
    const ownerId = crypto.randomUUID();
    const business = createBusiness(ownerId, {
      name: "Local shop",
      category: "Groceries",
      ward: WARDS[0],
      hours: "",
      about: "",
    });
    const item = addCatalogItem(ownerId, business.id, {
      name: "Rice",
      price: 2500,
      unit: "bag",
    });
    createUpdate(ownerId, { author: "Owner", text: "Store is open." });

    const workspace = getWorkspace(ownerId);
    expect(workspace.businesses[0]?.id).toBe(business.id);
    expect(workspace.businesses[0]?.items).toEqual([item]);
    expect(workspace.chats[0]).toMatchObject({
      id: business.contactId,
      kind: "business",
      name: business.name,
    });
    expect(workspace.updates[0]?.text).toBe("Store is open.");
  });

  it("rejects oversized status videos before upload", async () => {
    const ownerId = crypto.randomUUID();
    const video = new Blob([new Uint8Array(10 * 1024 * 1024 + 1)], { type: "video/mp4" });

    await expect(
      createSharedUpdate(ownerId, {
        author: "Owner",
        text: "Community event",
        mediaBlob: video,
        mediaType: "video/mp4",
      }),
    ).rejects.toThrow("Choose a status video smaller than 10 MB.");
    expect(uploadMedia).not.toHaveBeenCalled();
  });

  it("uploads a voice status without requiring a text caption", async () => {
    const ownerId = crypto.randomUUID();
    uploadMedia.mockResolvedValue({ error: null });
    singleStatus.mockImplementation(async () => ({
      data: {
        ...insertStatus.mock.calls[0]?.[0],
        created_at: "2026-12-10T00:00:00.000Z",
        expires_at: "2026-12-11T00:00:00.000Z",
      },
      error: null,
    }));

    const update = await createSharedUpdate(ownerId, {
      author: "Owner",
      text: "",
      mediaBlob: new Blob(["voice recording"], { type: "audio/webm" }),
      mediaType: "audio/webm",
    });

    const mediaPath = String(update.mediaPath);
    expect(uploadMedia).toHaveBeenCalledWith(mediaPath, expect.any(Blob), {
      contentType: "audio/webm",
    });
    expect(insertStatus).toHaveBeenCalledWith(
      expect.objectContaining({ text: "", media_path: mediaPath }),
    );
    expect(update).toMatchObject({
      text: "",
      mediaPath,
      mediaType: "audio/webm",
    });
    expect(mediaPath).toMatch(new RegExp(`^status/${ownerId}/[0-9a-f-]+\\.webm$`));
  });

  it("requires either text or media for a status", async () => {
    await expect(
      createSharedUpdate(crypto.randomUUID(), { author: "Owner", text: " " }),
    ).rejects.toThrow("Write an update or add media before posting.");
    expect(uploadMedia).not.toHaveBeenCalled();
  });
});

describe("local messages", () => {
  it("queues messages locally for the selected account", () => {
    const firstAccount = crypto.randomUUID();
    const secondAccount = crypto.randomUUID();
    const chatId = crypto.randomUUID();

    const message = sendMessage(firstAccount, chatId, { type: "text", text: "Saved locally" });

    expect(message.status).toBe("pending");
    expect(getAllMessages(firstAccount)[chatId]).toEqual([message]);
    expect(localStorage.getItem(`abaji.messages.v2:${firstAccount}`)).not.toBeNull();
    expect(getAllMessages(secondAccount)).toEqual({});
  });

  it("flushes queued messages when the browser reconnects", async () => {
    const ownerId = crypto.randomUUID();
    const chatId = crypto.randomUUID();
    upsertMessage.mockResolvedValue({ error: null });
    Object.defineProperty(window.navigator, "onLine", { configurable: true, value: false });

    const message = sendMessage(ownerId, chatId, { type: "text", text: "Send when online" });
    expect(getAllMessages(ownerId)[chatId]?.[0]?.status).toBe("pending");
    expect(upsertMessage).not.toHaveBeenCalled();

    Object.defineProperty(window.navigator, "onLine", { configurable: true, value: true });
    window.dispatchEvent(new Event("online"));

    await vi.waitFor(() =>
      expect(upsertMessage).toHaveBeenCalledWith(
        expect.objectContaining({ client_id: message.id }),
        expect.anything(),
      ),
    );
    await vi.waitFor(() => expect(getAllMessages(ownerId)[chatId]?.[0]?.status).toBe("sent"));
  });

  it("uploads a queued photo and stores only its private path in the shared message", async () => {
    const ownerId = crypto.randomUUID();
    const chatId = crypto.randomUUID();
    upsertMessage.mockResolvedValue({ error: null });
    uploadMedia.mockResolvedValue({ error: null });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        blob: vi.fn().mockResolvedValue(new Blob(["photo"], { type: "image/jpeg" })),
      }),
    );

    const message = sendMessage(ownerId, chatId, {
      type: "image",
      dataUrl: "data:image/jpeg;base64,cGhvdG8=",
    });

    await vi.waitFor(() => expect(uploadMedia).toHaveBeenCalled());
    await vi.waitFor(() => expect(upsertMessage).toHaveBeenCalled());
    expect(uploadMedia).toHaveBeenCalledWith(
      `${ownerId}/${chatId}/${message.id}.jpg`,
      expect.any(Blob),
      { contentType: "image/jpeg", upsert: true },
    );
    expect(upsertMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        media_path: `${ownerId}/${chatId}/${message.id}.jpg`,
        body: { type: "image", path: `${ownerId}/${chatId}/${message.id}.jpg` },
      }),
      expect.anything(),
    );
  });
});
