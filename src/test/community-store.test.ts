import { beforeEach, describe, expect, it, vi } from "vitest";
import { naira, WARDS } from "@/lib/abaji-data";

describe("community wards", () => {
  it("includes Northeast and Southeast", () => {
    expect(WARDS).toContain("Northeast");
    expect(WARDS).toContain("Southeast");
  });
});

describe("channel posting permissions", () => {
  it("allows channel owners and admins to post but not members", () => {
    expect(canPostToChat("channel", "owner")).toBe(true);
    expect(canPostToChat("channel", "admin")).toBe(true);
    expect(canPostToChat("channel", "member")).toBe(false);
    expect(canPostToChat("group", "member")).toBe(true);
  });
});

const {
  deleteMessageAction,
  editMessageAction,
  insertStatus,
  insertMember,
  lookupUserAction,
  manageChatMemberAction,
  chatMemberListAction,
  chatMaybeSingle,
  chatSelect,
  chatInsertMutation,
  chatInsertResult,
  chatDelete,
  memberSelect,
  reactionDelete,
  reactionDeleteFilters,
  reactionUpsert,
  visibleProfileAvatars,
  signProfileAvatars,
  selectStatus,
  singleStatus,
  updateChatProfileAction,
  upsertMessage,
  uploadMedia,
  removeMedia,
  uploadBusinessMedia,
  ownsBusinessMedia,
  signBusinessMediaSingle,
  signBusinessMediaPreview,
  blockedUserAction,
  setBlockedUserAction,
  muteChatAction,
  removeBusinessMedia,
  businessEnquiryMemberships,
  businessEnquiryChats,
  businessEnquiryMessages,
  businessEnquiryProfiles,
  messageSelect,
  profileSelect,
  catalogUpdateResult,
  catalogDeleteResult,
  catalogVerifyResult,
  catalogUpdateMutation,
  catalogDeleteMutation,
  catalogSelect,
  catalogInsertResult,
  catalogInsertMutation,
  updateBusinessProfileAction,
} = vi.hoisted(() => {
  const singleStatus = vi.fn();
  const selectStatus = vi.fn(() => ({ single: singleStatus }));
  const reactionDeleteFilters = vi.fn();
  const reactionDelete = vi.fn(() => {
    let filterCount = 0;
    const query: { eq: (column: string, value: string) => unknown } = {
      eq: (column, value) => {
        reactionDeleteFilters(column, value);
        filterCount += 1;
        return filterCount === 3 ? Promise.resolve({ error: null }) : query;
      },
    };
    return query;
  });
  const chatMemberListAction = vi.fn();
  const businessEnquiryMemberships = vi.fn();
  const businessEnquiryChats = vi.fn();
  const businessEnquiryMessages = vi.fn();
  const businessEnquiryProfiles = vi.fn();
  const chatMaybeSingle = vi.fn();
  const chatEq = vi.fn(() => ({ maybeSingle: chatMaybeSingle }));
  const chatSelect = vi.fn((columns: string) =>
    columns === "id" ? { in: vi.fn(() => ({ eq: businessEnquiryChats })) } : { eq: chatEq },
  );
  const chatInsertResult = vi.fn();
  const chatInsertMutation = vi.fn(() => {
    const builder = {
      select: vi.fn(() => builder),
      single: chatInsertResult,
    };
    return builder;
  });
  const chatDelete = vi.fn(() => ({ eq: vi.fn(() => Promise.resolve({ error: null })) }));
  const memberSelect = vi.fn((columns: string) => ({
    eq: columns === "chat_id" ? businessEnquiryMemberships : chatMemberListAction,
  }));
  const messageSelect = vi.fn(() => ({
    in: vi.fn(() => ({
      eq: vi.fn(() => ({
        like: vi.fn(() => ({
          order: vi.fn(() => ({ limit: businessEnquiryMessages })),
        })),
      })),
    })),
  }));
  const profileSelect = vi.fn(() => ({ in: businessEnquiryProfiles }));
  const catalogUpdateResult = vi.fn();
  const catalogDeleteResult = vi.fn();
  const catalogVerifyResult = vi.fn();
  const catalogInsertResult = vi.fn();
  const catalogInsertMutation = vi.fn(() => {
    const builder = {
      select: vi.fn(() => builder),
      single: catalogInsertResult,
    };
    return builder;
  });
  const updateBusinessProfileAction = vi.fn();
  const catalogUpdateMutation = vi.fn(() => {
    const builder = {
      eq: vi.fn(() => builder),
      select: vi.fn(() => builder),
      maybeSingle: catalogUpdateResult,
    };
    return builder;
  });
  const catalogDeleteMutation = vi.fn(() => {
    const builder = {
      eq: vi.fn(() => builder),
      select: vi.fn(() => builder),
      maybeSingle: catalogDeleteResult,
    };
    return builder;
  });
  const catalogSelect = vi.fn(() => {
    const builder = {
      eq: vi.fn(() => builder),
      maybeSingle: catalogVerifyResult,
    };
    return builder;
  });
  return {
    insertStatus: vi.fn((_row: Record<string, unknown>) => ({ select: selectStatus })),
    insertMember: vi.fn(() => Promise.resolve({ error: null })),
    lookupUserAction: vi.fn(),
    chatMemberListAction,
    businessEnquiryMemberships,
    businessEnquiryChats,
    businessEnquiryMessages,
    businessEnquiryProfiles,
    messageSelect,
    profileSelect,
    catalogUpdateResult,
    catalogDeleteResult,
    catalogVerifyResult,
    catalogUpdateMutation,
    catalogDeleteMutation,
    catalogSelect,
    catalogInsertResult,
    catalogInsertMutation,
    updateBusinessProfileAction,
    chatMaybeSingle,
    chatSelect,
    chatInsertMutation,
    chatInsertResult,
    chatDelete,
    memberSelect,
    reactionDelete,
    reactionDeleteFilters,
    reactionUpsert: vi.fn(() => Promise.resolve({ error: null })),
    visibleProfileAvatars: vi.fn(),
    signProfileAvatars: vi.fn(),
    editMessageAction: vi.fn(),
    deleteMessageAction: vi.fn(),
    manageChatMemberAction: vi.fn(),
    updateChatProfileAction: vi.fn(),
    selectStatus,
    singleStatus,
    upsertMessage: vi.fn(),
    uploadMedia: vi.fn(),
    removeMedia: vi.fn(),
    uploadBusinessMedia: vi.fn(),
    ownsBusinessMedia: vi.fn(),
    signBusinessMediaSingle: vi.fn(),
    signBusinessMediaPreview: vi.fn(),
    blockedUserAction: vi.fn(),
    setBlockedUserAction: vi.fn(),
    muteChatAction: vi.fn(),
    removeBusinessMedia: vi.fn(),
  };
});
vi.mock("@/lib/business-media-signing", () => ({
  signBusinessMediaPreview,
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: vi.fn((name: string, args: Record<string, unknown>) =>
      name === "edit_own_text_message"
        ? editMessageAction(args)
        : name === "delete_own_text_message"
          ? deleteMessageAction(args)
          : name === "manage_chat_member"
            ? manageChatMemberAction(args)
            : name === "lookup_user_by_email"
              ? lookupUserAction(args)
              : name === "update_chat_profile"
                ? updateChatProfileAction(args)
                : name === "visible_profile_avatars"
                  ? visibleProfileAvatars(args)
                  : name === "update_business_profile"
                    ? updateBusinessProfileAction(args)
                    : name === "owns_business_catalog_media"
                      ? ownsBusinessMedia(args)
                      : name === "is_user_blocked"
                        ? blockedUserAction(args)
                        : name === "set_user_blocked"
                          ? setBlockedUserAction(args)
                          : name === "set_chat_muted"
                            ? muteChatAction(args)
                            : Promise.resolve({ data: [], error: null }),
    ),
    from: vi.fn((table: string) => {
      if (table === "status_updates") return { insert: insertStatus };
      if (table === "message_reactions") return { delete: reactionDelete, upsert: reactionUpsert };
      if (table === "chat_members") return { insert: insertMember, select: memberSelect };
      if (table === "chats") {
        return { select: chatSelect, insert: chatInsertMutation, delete: chatDelete };
      }
      if (table === "messages") return { select: messageSelect, upsert: upsertMessage };
      if (table === "profiles") return { select: profileSelect };
      if (table === "catalog_items") {
        return {
          update: catalogUpdateMutation,
          delete: catalogDeleteMutation,
          select: catalogSelect,
          insert: catalogInsertMutation,
        };
      }
      return { upsert: upsertMessage };
    }),
    storage: {
      from: vi.fn((bucket: string) =>
        bucket === "profile-avatars"
          ? { createSignedUrls: signProfileAvatars }
          : bucket === "business-catalog-media"
            ? {
                upload: uploadBusinessMedia,
                createSignedUrl: signBusinessMediaSingle,
                remove: removeBusinessMedia,
              }
            : { upload: uploadMedia, remove: removeMedia },
      ),
    },
  },
}));
import {
  addCatalogItem,
  addSharedCatalogItem,
  buildBusinessOrderEnquiry,
  canPostToChat,
  createBusiness,
  createChat,
  createSharedChat,
  getSharedUserBlocked,
  createSharedUpdate,
  createUpdate,
  getVisibleProfileAvatarUrls,
  getWorkspace,
  inviteSharedChatMember,
  listBusinessEnquiries,
  removeSharedCatalogItem,
  saveSharedBusinessProfile,
  setSharedChatMuted,
  setSharedUserBlocked,
  updateSharedCatalogItem,
  manageSharedChatMember,
  uploadBusinessCatalogImage,
  updateSharedChatProfile,
} from "@/lib/community-store";
import {
  createMessageReply,
  deleteOwnTextMessage,
  editOwnTextMessage,
  getAllMessages,
  previewOf,
  uploadChatAttachment,
  sendMessage,
  toggleMessageReaction,
} from "@/lib/chat-store";

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  Object.defineProperty(window.navigator, "onLine", { configurable: true, value: true });
  vi.unstubAllGlobals();
  uploadMedia.mockResolvedValue({ data: { path: "uploaded" }, error: null });
  removeMedia.mockResolvedValue({ data: [], error: null });
  uploadBusinessMedia.mockResolvedValue({ data: { path: "uploaded" }, error: null });
  ownsBusinessMedia.mockResolvedValue({ data: true, error: null });
  signBusinessMediaSingle.mockResolvedValue({
    data: { signedUrl: "https://example.test/business-logo" },
    error: null,
  });
  signBusinessMediaPreview.mockResolvedValue({ signedUrl: "https://example.test/business-logo" });
  blockedUserAction.mockResolvedValue({ data: false, error: null });
  setBlockedUserAction.mockResolvedValue({ data: undefined, error: null });
  muteChatAction.mockResolvedValue({ data: undefined, error: null });
  removeBusinessMedia.mockResolvedValue({ data: [], error: null });
  businessEnquiryMemberships.mockResolvedValue({ data: [{ chat_id: "direct-chat" }], error: null });
  businessEnquiryChats.mockResolvedValue({ data: [{ id: "direct-chat" }], error: null });
  businessEnquiryMessages.mockResolvedValue({ data: [], error: null });
  businessEnquiryProfiles.mockResolvedValue({ data: [], error: null });
  catalogUpdateResult.mockResolvedValue({ data: null, error: null });
  catalogDeleteResult.mockResolvedValue({ data: null, error: null });
  catalogVerifyResult.mockResolvedValue({ data: null, error: null });
  catalogInsertResult.mockResolvedValue({ data: null, error: null });
  updateBusinessProfileAction.mockResolvedValue({ data: "pending", error: null });
});

describe("business order enquiries", () => {
  it("finds incoming cart enquiries and resolves customer names", async () => {
    const ownerId = crypto.randomUUID();
    const customerId = crypto.randomUUID();
    const business = createBusiness(ownerId, {
      name: "Corner Shop",
      category: "Groceries",
      ward: WARDS[0],
      hours: "",
      about: "",
    });
    businessEnquiryMessages.mockResolvedValue({
      data: [
        {
          client_id: crypto.randomUUID(),
          chat_id: "direct-chat",
          sender_id: customerId,
          created_at: "2026-12-17T08:00:00.000Z",
          body: {
            text: buildBusinessOrderEnquiry("Corner Shop", [
              { name: "Rice", unit: "kg", price: 1000, quantity: 1 },
            ]),
          },
        },
        {
          client_id: crypto.randomUUID(),
          chat_id: "direct-chat",
          sender_id: ownerId,
          created_at: "2026-12-17T08:01:00.000Z",
          body: { text: "Order enquiry for Corner Shop\nThis is my own message." },
        },
      ],
      error: null,
    });
    businessEnquiryProfiles.mockResolvedValue({
      data: [{ id: customerId, name: "Amina" }],
      error: null,
    });

    const enquiries = await listBusinessEnquiries(ownerId, business.id);

    expect(enquiries).toHaveLength(1);
    expect(enquiries[0]?.senderName).toBe("Amina");
    expect(enquiries[0]?.chatId).toBe("direct-chat");
    expect(enquiries[0]?.text).toContain("No payment has been made.");
  });

  it("does not allow another account to access a seller enquiry list", async () => {
    const business = createBusiness(crypto.randomUUID(), {
      name: "Private Store",
      category: "Groceries",
      ward: WARDS[0],
      hours: "",
      about: "",
    });

    await expect(listBusinessEnquiries(crypto.randomUUID(), business.id)).rejects.toThrow(
      "Only the business owner can view these enquiries.",
    );
    expect(businessEnquiryMemberships).not.toHaveBeenCalled();
  });

  it("includes each quantity, line total, order total, and no-payment note", () => {
    const enquiry = buildBusinessOrderEnquiry("Community Store", [
      { name: "Rice", unit: "kg", price: 1500, quantity: 2 },
      { name: "Beans", unit: "bag", price: 2500, quantity: 1 },
    ]);

    expect(enquiry).toContain(`2 × Rice (kg) — ${naira(3000)}`);
    expect(enquiry).toContain(`1 × Beans (bag) — ${naira(2500)}`);
    expect(enquiry).toContain(`Total: ${naira(5500)}`);
    expect(enquiry).toContain("No payment has been made.");
  });

  it("rejects empty carts and invalid quantities", () => {
    expect(() => buildBusinessOrderEnquiry("Community Store", [])).toThrow(
      "Add an available product to your cart first.",
    );
    expect(() =>
      buildBusinessOrderEnquiry("Community Store", [
        { name: "Rice", unit: "kg", price: 1500, quantity: 0 },
      ]),
    ).toThrow("Your cart has an invalid product or quantity.");
  });
});

describe("business profile updates", () => {
  it("saves owner-edited details and marks the listing for review", async () => {
    const ownerId = crypto.randomUUID();
    const business = createBusiness(ownerId, {
      name: "Old Store",
      category: "Groceries",
      ward: WARDS[0],
      hours: "9 to 5",
      about: "Old details",
    });

    await saveSharedBusinessProfile(ownerId, business.id, {
      name: "New Store",
      category: "Food",
      ward: WARDS[1],
      hours: "8 to 6",
      about: "Fresh local goods",
    });

    expect(updateBusinessProfileAction).toHaveBeenCalledWith({
      _business_id: business.id,
      _name: "New Store",
      _category: "Food",
      _ward: WARDS[1],
      _hours: "8 to 6",
      _about: "Fresh local goods",
    });
    expect(getWorkspace(ownerId).businesses[0]).toMatchObject({
      name: "New Store",
      ward: WARDS[1],
      verified: false,
    });
  });

  it("rejects invalid details before calling the database", async () => {
    const ownerId = crypto.randomUUID();
    const business = createBusiness(ownerId, {
      name: "Store",
      category: "Food",
      ward: WARDS[0],
      hours: "",
      about: "",
    });

    await expect(
      saveSharedBusinessProfile(ownerId, business.id, {
        name: " ",
        category: "Food",
        ward: WARDS[0],
        hours: "",
        about: "",
      }),
    ).rejects.toThrow("Business name must be 1 to 80 characters.");
    expect(updateBusinessProfileAction).not.toHaveBeenCalled();
  });
});

describe("shared group and channel creation", () => {
  it("creates an announcement channel with a description and invited members", async () => {
    const ownerId = crypto.randomUUID();
    const channelId = crypto.randomUUID();
    const inviteeId = crypto.randomUUID();
    chatInsertResult.mockResolvedValue({
      data: {
        id: channelId,
        title: "Ward updates",
        ward: WARDS[0],
        kind: "channel",
        description: "Local announcements",
        created_by: ownerId,
      },
      error: null,
    });
    lookupUserAction.mockResolvedValue({
      data: [{ id: inviteeId, name: "Member", ward: WARDS[0] }],
      error: null,
    });

    const channel = await createSharedChat(ownerId, {
      name: "Ward updates",
      kind: "channel",
      ward: WARDS[0],
      description: "Local announcements",
      memberEmails: "member@example.com",
    });

    expect(channel.kind).toBe("channel");
    expect(channel.description).toBe("Local announcements");
    expect(channel.canPost).toBe(true);
    expect(chatInsertMutation).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "channel", description: "Local announcements" }),
    );
    expect(insertMember).toHaveBeenCalledTimes(2);
  });
});

describe("conversation privacy controls", () => {
  it("reads and changes per-user block state through secured RPCs", async () => {
    const ownerId = crypto.randomUUID();
    const peerId = crypto.randomUUID();
    blockedUserAction.mockResolvedValue({ data: true, error: null });

    await expect(getSharedUserBlocked(ownerId, peerId)).resolves.toBe(true);
    await setSharedUserBlocked(peerId, true);

    expect(blockedUserAction).toHaveBeenCalledWith({ _user_id: peerId });
    expect(setBlockedUserAction).toHaveBeenCalledWith({
      _user_id: peerId,
      _blocked: true,
    });
  });

  it("persists the mute state and updates the local conversation", async () => {
    const ownerId = crypto.randomUUID();
    const chatId = crypto.randomUUID();
    const chat = createChat(ownerId, {
      name: "Ward group",
      kind: "group",
      ward: WARDS[0],
    });
    await setSharedChatMuted(ownerId, chat.id, true);

    expect(muteChatAction).toHaveBeenCalledWith({ _chat_id: chat.id, _muted: true });
    expect(getWorkspace(ownerId).chats[0]).toMatchObject({ id: chat.id, muted: true });
  });
});

describe("business catalog pictures", () => {
  it("uploads JPEGs to the owner's business folder and returns a signed URL", async () => {
    const result = await uploadBusinessCatalogImage(
      "owner-id",
      "business-id",
      new Blob(["jpeg"], { type: "image/jpeg" }),
      "logo",
    );

    expect(result.url).toBe("https://example.test/business-logo");
    expect(result.path).toMatch(/^owner-id\/business-id\/logo\/.+\.jpg$/);
    expect(uploadBusinessMedia).toHaveBeenCalledWith(
      result.path,
      expect.any(Blob),
      expect.objectContaining({ contentType: "image/jpeg", upsert: false }),
    );
    expect(signBusinessMediaPreview).toHaveBeenCalledWith({
      data: { businessId: "business-id", path: result.path },
    });
  });

  it("rejects non-JPEG pictures before upload", async () => {
    await expect(
      uploadBusinessCatalogImage(
        "owner-id",
        "business-id",
        new Blob(["image"], { type: "image/png" }),
        "products",
      ),
    ).rejects.toThrow("Prepare the picture as a JPEG before upload.");
    expect(uploadBusinessMedia).not.toHaveBeenCalled();
  });

  it("does not upload a picture when the signed-in user does not own the business", async () => {
    ownsBusinessMedia.mockResolvedValue({ data: false, error: null });

    await expect(
      uploadBusinessCatalogImage(
        crypto.randomUUID(),
        crypto.randomUUID(),
        new Blob(["jpeg"], { type: "image/jpeg" }),
        "logo",
      ),
    ).rejects.toThrow("Only the signed-in owner");
    expect(uploadBusinessMedia).not.toHaveBeenCalled();
  });

  it("explains how to fix a storage read-policy failure after upload", async () => {
    signBusinessMediaPreview.mockRejectedValue(new Error("Object not found"));

    await expect(
      uploadBusinessCatalogImage(
        crypto.randomUUID(),
        crypto.randomUUID(),
        new Blob(["jpeg"], { type: "image/jpeg" }),
        "logo",
      ),
    ).rejects.toThrow("couldn't authorize its preview");
    expect(removeBusinessMedia).toHaveBeenCalledWith(
      expect.arrayContaining([expect.stringMatching(/\/logo\/.+\.jpg$/)]),
    );
  });

  it("adds a product picture and keeps its signed preview URL", async () => {
    const ownerId = crypto.randomUUID();
    const business = createBusiness(ownerId, {
      name: "Market Stall",
      category: "Groceries",
      ward: WARDS[0],
      hours: "",
      about: "",
    });
    const itemId = crypto.randomUUID();
    catalogInsertResult.mockResolvedValue({
      data: {
        id: itemId,
        business_id: business.id,
        name: "Rice",
        price: 1200,
        unit: "kg",
        in_stock: true,
        image_path: `${ownerId}/${business.id}/products/rice.jpg`,
      },
      error: null,
    });

    const item = await addSharedCatalogItem(ownerId, business.id, {
      name: "Rice",
      price: 1200,
      unit: "kg",
      image: {
        path: `${ownerId}/${business.id}/products/rice.jpg`,
        url: "https://example.test/rice.jpg",
      },
    });

    expect(item.imageUrl).toBe("https://example.test/rice.jpg");
  });

  it("updates product details and stock in the owner catalog", async () => {
    const ownerId = crypto.randomUUID();
    const business = createBusiness(ownerId, {
      name: "Market Stall",
      category: "Groceries",
      ward: WARDS[0],
      hours: "",
      about: "",
    });
    const item = addCatalogItem(ownerId, business.id, {
      name: "Rice",
      price: 1200,
      unit: "kg",
    });
    catalogUpdateResult.mockResolvedValue({
      data: {
        id: item.id,
        business_id: business.id,
        name: "Rice",
        price: 1400,
        unit: "kg",
        in_stock: false,
        image_path: null,
      },
      error: null,
    });

    await updateSharedCatalogItem(ownerId, business.id, item.id, {
      name: "Rice",
      price: 1400,
      unit: "kg",
      inStock: false,
    });

    expect(
      getWorkspace(ownerId).businesses[0]?.items.find((catalogItem) => catalogItem.id === item.id),
    ).toMatchObject({ price: 1400, inStock: false });
  });

  it("removes a product from the owner catalog after the server confirms deletion", async () => {
    const ownerId = crypto.randomUUID();
    const business = createBusiness(ownerId, {
      name: "Market Stall",
      category: "Groceries",
      ward: WARDS[0],
      hours: "",
      about: "",
    });
    const item = addCatalogItem(ownerId, business.id, {
      name: "Rice",
      price: 1200,
      unit: "kg",
    });
    catalogDeleteResult.mockResolvedValue({ data: { id: item.id }, error: null });

    await removeSharedCatalogItem(ownerId, business.id, item.id);

    expect(getWorkspace(ownerId).businesses[0]?.items).toEqual([]);
  });
});

describe("chat attachments", () => {
  it("uploads valid PDFs to a private per-user chat path", async () => {
    const path = await uploadChatAttachment(
      "member-id",
      "chat-id",
      new File(["%PDF-1.7"], "notice.pdf", { type: "application/pdf" }),
    );

    expect(path).toMatch(/^member-id\/chat-id\/[0-9a-f-]+\.pdf$/i);
    expect(uploadMedia).toHaveBeenCalledWith(path, expect.any(File), {
      contentType: "application/pdf",
      upsert: false,
    });
  });

  it("uploads a valid MP4 with the bucket's supported content type", async () => {
    const path = await uploadChatAttachment(
      "member-id",
      "chat-id",
      new File(["0000ftypisom"], "clip.mp4", { type: "video/mp4" }),
    );

    expect(path).toMatch(/^member-id\/chat-id\/[0-9a-f-]+\.mp4$/i);
    expect(uploadMedia).toHaveBeenCalledWith(path, expect.any(File), {
      contentType: "video/mp4",
      upsert: false,
    });
  });

  it("rejects unsupported or invalid files before upload", async () => {
    await expect(
      uploadChatAttachment(
        "member-id",
        "chat-id",
        new File(["not a PDF"], "notice.pdf", { type: "application/pdf" }),
      ),
    ).rejects.toThrow("not a valid PDF");
    await expect(
      uploadChatAttachment(
        "member-id",
        "chat-id",
        new File(["hello"], "notes.txt", { type: "text/plain" }),
      ),
    ).rejects.toThrow("Only MP4 videos and PDF documents");
    expect(uploadMedia).not.toHaveBeenCalled();
  });

  it("reports storage upload errors instead of saving a broken attachment", async () => {
    uploadMedia.mockResolvedValue({
      data: null,
      error: { message: "Storage is unavailable" },
    });

    await expect(
      uploadChatAttachment(
        "member-id",
        "chat-id",
        new File(["%PDF-1.7"], "notice.pdf", { type: "application/pdf" }),
      ),
    ).rejects.toThrow("Could not upload this attachment: Storage is unavailable");
  });

  it("requires a connection to upload files and describes document messages", async () => {
    Object.defineProperty(window.navigator, "onLine", { configurable: true, value: false });
    await expect(
      uploadChatAttachment(
        "member-id",
        "chat-id",
        new File(["%PDF-1.7"], "notice.pdf", { type: "application/pdf" }),
      ),
    ).rejects.toThrow("Connect to the internet");
    expect(previewOf({ type: "document", name: "notice.pdf", size: 12, path: "file.pdf" })).toBe(
      "Document: notice.pdf",
    );
  });
});

describe("local workspace", () => {
  it("uses the validated member-management RPC for group actions", async () => {
    const chatId = crypto.randomUUID();
    const targetUserId = crypto.randomUUID();
    manageChatMemberAction.mockResolvedValue({ data: null, error: null });

    await manageSharedChatMember(chatId, targetUserId, "set_role", "admin");

    expect(manageChatMemberAction).toHaveBeenCalledWith({
      _chat_id: chatId,
      _target_user_id: targetUserId,
      _action: "set_role",
      _role: "admin",
    });
  });

  it("saves group profile details through the server-authorized RPC", async () => {
    const ownerId = crypto.randomUUID();
    const chatId = crypto.randomUUID();
    const updatedChat = {
      id: chatId,
      kind: "group" as const,
      title: "Neighbourhood",
      description: "Local updates",
      ward: WARDS[1],
      created_by: ownerId,
      created_at: new Date().toISOString(),
    };
    updateChatProfileAction.mockResolvedValue({ data: null, error: null });
    chatMaybeSingle.mockResolvedValue({ data: updatedChat, error: null });
    chatMemberListAction.mockResolvedValue({
      data: [{ user_id: ownerId }],
      error: null,
    });

    await expect(
      updateSharedChatProfile(ownerId, chatId, {
        title: " Neighbourhood ",
        ward: WARDS[1],
        description: " Local updates ",
      }),
    ).resolves.toMatchObject({
      name: "Neighbourhood",
      description: "Local updates",
      ward: WARDS[1],
    });

    expect(updateChatProfileAction).toHaveBeenCalledWith({
      _chat_id: chatId,
      _title: "Neighbourhood",
      _ward: WARDS[1],
      _description: "Local updates",
    });
  });

  it("invites an existing account by normalized email as a regular member", async () => {
    const chatId = crypto.randomUUID();
    const invitee = { id: crypto.randomUUID(), name: "Amina", ward: WARDS[0] };
    lookupUserAction.mockResolvedValue({ data: [invitee], error: null });

    await expect(inviteSharedChatMember(chatId, "  AMINA@example.com ")).resolves.toEqual(invitee);

    expect(lookupUserAction).toHaveBeenCalledWith({ _email: "amina@example.com" });
    expect(insertMember).toHaveBeenCalledWith({
      chat_id: chatId,
      user_id: invitee.id,
      role: "member",
    });
  });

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

  it("uses only avatars returned by the privacy-filtered server lookup", async () => {
    const visibleUserId = crypto.randomUUID();
    const hiddenUserId = crypto.randomUUID();
    visibleProfileAvatars.mockResolvedValue({
      data: [{ object_name: `${visibleUserId}/avatar.jpg` }],
      error: null,
    });
    signProfileAvatars.mockResolvedValue({
      data: [
        {
          path: `${visibleUserId}/avatar.jpg`,
          signedUrl: "https://images.example/visible-avatar.jpg",
          error: null,
        },
      ],
      error: null,
    });

    await expect(
      getVisibleProfileAvatarUrls([visibleUserId, hiddenUserId, visibleUserId]),
    ).resolves.toEqual(new Map([[visibleUserId, "https://images.example/visible-avatar.jpg"]]));
    expect(visibleProfileAvatars).toHaveBeenCalledWith({
      _user_ids: [visibleUserId, hiddenUserId],
    });
    expect(signProfileAvatars).toHaveBeenCalledWith([`${visibleUserId}/avatar.jpg`], 300);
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

  it("persists reply references with queued messages and syncs them to Supabase", async () => {
    const ownerId = crypto.randomUUID();
    const senderId = crypto.randomUUID();
    const chatId = crypto.randomUUID();
    const messageId = crypto.randomUUID();
    const quotedMessage = {
      id: messageId,
      chatId,
      mine: false,
      senderId,
      at: Date.now(),
      status: "saved" as const,
      body: { type: "text" as const, text: "Can you help me?" },
    };
    const replyTo = createMessageReply(quotedMessage, ownerId, "Amina");

    expect(replyTo).toEqual({
      messageId,
      senderId,
      senderLabel: "Amina",
      preview: "Can you help me?",
    });

    upsertMessage.mockResolvedValue({ error: null });
    const reply = sendMessage(ownerId, chatId, {
      type: "text",
      text: "Yes, I can.",
      replyTo,
    });

    expect(getAllMessages(ownerId)[chatId]?.[0]?.body.replyTo).toEqual(replyTo);
    await vi.waitFor(() =>
      expect(upsertMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          client_id: reply.id,
          body: { type: "text", text: "Yes, I can.", replyTo },
        }),
        expect.anything(),
      ),
    );
  });

  it("adds a reaction with its chat and message identifiers", async () => {
    const ownerId = crypto.randomUUID();
    const chatId = crypto.randomUUID();
    const messageId = crypto.randomUUID();

    await toggleMessageReaction(ownerId, chatId, messageId, "👍", null);

    expect(reactionUpsert).toHaveBeenCalledWith(
      { chat_id: chatId, client_id: messageId, user_id: ownerId, emoji: "👍" },
      { onConflict: "client_id,user_id" },
    );
  });

  it("removes the current user's reaction from the selected chat message", async () => {
    const ownerId = crypto.randomUUID();
    const chatId = crypto.randomUUID();
    const messageId = crypto.randomUUID();

    await toggleMessageReaction(ownerId, chatId, messageId, "👍", "👍");

    expect(reactionDeleteFilters.mock.calls).toEqual([
      ["chat_id", chatId],
      ["client_id", messageId],
      ["user_id", ownerId],
    ]);
  });

  it("edits sent text messages while preserving reply metadata", async () => {
    const ownerId = crypto.randomUUID();
    const chatId = crypto.randomUUID();
    const replyTo = {
      messageId: crypto.randomUUID(),
      senderId: crypto.randomUUID(),
      senderLabel: "Amina",
      preview: "Can you help me?",
    };
    upsertMessage.mockResolvedValue({ error: null });
    editMessageAction.mockResolvedValue({ data: true, error: null });
    const message = sendMessage(ownerId, chatId, {
      type: "text",
      text: "Old text",
      replyTo,
    });
    await vi.waitFor(() => expect(getAllMessages(ownerId)[chatId]?.[0]?.status).toBe("sent"));

    await editOwnTextMessage(ownerId, chatId, message.id, "  Updated text  ");

    expect(editMessageAction).toHaveBeenCalledWith({
      _client_id: message.id,
      _text: "Updated text",
    });
    expect(getAllMessages(ownerId)[chatId]?.[0]).toMatchObject({
      body: { type: "text", text: "Updated text", replyTo },
      edited: true,
    });
  });

  it("deletes only after the server confirms the own-message action", async () => {
    const ownerId = crypto.randomUUID();
    const chatId = crypto.randomUUID();
    upsertMessage.mockResolvedValue({ error: null });
    deleteMessageAction.mockResolvedValue({ data: true, error: null });
    const message = sendMessage(ownerId, chatId, { type: "text", text: "Remove this" });
    await vi.waitFor(() => expect(getAllMessages(ownerId)[chatId]?.[0]?.status).toBe("sent"));

    await deleteOwnTextMessage(ownerId, chatId, message.id);

    expect(deleteMessageAction).toHaveBeenCalledWith({ _client_id: message.id });
    expect(getAllMessages(ownerId)[chatId]).toEqual([]);
  });

  it("keeps a sent message locally if the server rejects deletion", async () => {
    const ownerId = crypto.randomUUID();
    const chatId = crypto.randomUUID();
    upsertMessage.mockResolvedValue({ error: null });
    deleteMessageAction.mockResolvedValue({
      data: null,
      error: new Error("This message cannot be deleted."),
    });
    const message = sendMessage(ownerId, chatId, { type: "text", text: "Keep this" });
    await vi.waitFor(() => expect(getAllMessages(ownerId)[chatId]?.[0]?.status).toBe("sent"));

    await expect(deleteOwnTextMessage(ownerId, chatId, message.id)).rejects.toThrow(
      "This message cannot be deleted.",
    );
    expect(getAllMessages(ownerId)[chatId]).toContainEqual(
      expect.objectContaining({ id: message.id }),
    );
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
