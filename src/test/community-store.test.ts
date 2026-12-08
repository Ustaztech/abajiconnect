import { beforeEach, describe, expect, it } from "vitest";
import { WARDS } from "@/lib/abaji-data";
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
  it("saves messages to the selected account without simulating delivery", () => {
    const firstAccount = crypto.randomUUID();
    const secondAccount = crypto.randomUUID();
    const chatId = crypto.randomUUID();

    const message = sendMessage(firstAccount, chatId, { type: "text", text: "Saved locally" });

    expect(message.status).toBe("saved");
    expect(getAllMessages(firstAccount)[chatId]).toEqual([message]);
    expect(localStorage.getItem(`abaji.messages.v2:${firstAccount}`)).not.toBeNull();
    expect(getAllMessages(secondAccount)).toEqual({});
  });
});
