import { describe, expect, it } from "vitest";
import { mapUnreadCounts } from "@/lib/chat-store";

describe("mapUnreadCounts", () => {
  it("maps unread totals to each conversation", () => {
    expect(
      mapUnreadCounts([
        { chat_id: "chat-a", unread_count: 3 },
        { chat_id: "chat-b", unread_count: 1 },
      ]),
    ).toEqual({ "chat-a": 3, "chat-b": 1 });
  });

  it("returns an empty result when there are no unread conversations", () => {
    expect(mapUnreadCounts([])).toEqual({});
  });
});
