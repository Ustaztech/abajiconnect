import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  subscribeCallback: vi.fn(),
  channel: {
    on: vi.fn(),
    subscribe: vi.fn(),
    track: vi.fn(),
    presenceState: vi.fn(),
  },
  removeChannel: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    channel: vi.fn(() => mocks.channel),
    removeChannel: mocks.removeChannel,
  },
}));

import { useChatTyping } from "@/lib/chat-store";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.channel.on.mockReturnValue(mocks.channel);
  mocks.channel.track.mockResolvedValue("ok");
  mocks.channel.presenceState.mockReturnValue({});
  mocks.channel.subscribe.mockImplementation((callback) => {
    mocks.subscribeCallback.mockImplementation(callback);
    return mocks.channel;
  });
});

describe("useChatTyping", () => {
  it("stops typing while keeping the user online in the chat presence", async () => {
    const { result, unmount } = renderHook(() => useChatTyping("owner-id", "chat-id"));

    await act(async () => {
      mocks.subscribeCallback("SUBSCRIBED");
    });
    await waitFor(() => {
      expect(mocks.channel.track).toHaveBeenCalledWith({
        user_id: "owner-id",
        online: true,
        typing: false,
      });
    });

    act(() => result.current.notifyTyping());
    await waitFor(() => {
      expect(mocks.channel.track).toHaveBeenCalledWith({
        user_id: "owner-id",
        online: true,
        typing: true,
      });
    });

    act(() => result.current.stopTyping());
    await waitFor(() => {
      expect(mocks.channel.track).toHaveBeenLastCalledWith({
        user_id: "owner-id",
        online: true,
        typing: false,
      });
    });

    unmount();
  });
});
