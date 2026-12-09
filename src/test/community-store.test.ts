import { beforeEach, describe, expect, it, vi } from "vitest";
import { WARDS } from "@/lib/abaji-data";
const { upsertMessage } = vi.hoisted(() => ({ upsertMessage: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: vi.fn(() => ({ upsert: upsertMessage })),
  },
}));
import {
  addCatalogItem,
  createBusiness,
  createChat,
  createUpdate,
  getWorkspace,
} from "@/lib/community-store";
import { getAllMessages, sendMessage } from "@/lib/chat-store";

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  Object.defineProperty(window.navigator, "onLine", { configurable: true, value: true });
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
});
