import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import type { Database } from "@/integrations/supabase/types";
import { cleanupExpiredStatusMedia } from "@/lib/status-media-cleanup";

function createCleanupClient(
  statuses: Array<{ id: string; media_path: string | null }>,
  storageErrors: Array<Error | null>,
) {
  const limit = vi
    .fn()
    .mockResolvedValueOnce({ data: statuses, error: null })
    .mockResolvedValue({ data: [], error: null });
  const order = vi.fn(() => ({ limit }));
  const lte = vi.fn(() => ({ order }));
  const select = vi.fn(() => ({ lte }));
  const deletedRows = vi.fn().mockResolvedValue({
    data: statuses.map(({ id }) => ({ id })),
    error: null,
  });
  const inFilter = vi.fn(() => ({ select: deletedRows }));
  const deleteRows = vi.fn(() => ({ in: inFilter }));
  const from = vi.fn(() => ({ select, delete: deleteRows }));
  const remove = vi.fn(async () => ({ error: storageErrors.shift() ?? null }));
  const client = {
    from,
    storage: { from: vi.fn(() => ({ remove })) },
  } as unknown as SupabaseClient<Database>;

  return { client, from, remove, deleteRows, inFilter };
}

describe("expired status media cleanup", () => {
  it("removes media before deleting expired statuses and stops when caught up", async () => {
    const cleanupClient = createCleanupClient(
      [
        { id: "status-with-media", media_path: "status/user/photo.jpg" },
        { id: "text-only-status", media_path: null },
      ],
      [null],
    );

    await expect(cleanupExpiredStatusMedia(cleanupClient.client)).resolves.toEqual({
      deletedStatuses: 2,
      processedMedia: 1,
      hasMore: false,
    });

    expect(cleanupClient.remove).toHaveBeenCalledWith(["status/user/photo.jpg"]);
    expect(cleanupClient.inFilter).toHaveBeenCalledWith("id", [
      "status-with-media",
      "text-only-status",
    ]);
    expect(cleanupClient.from).toHaveBeenCalledTimes(3);
  });

  it("does not delete expired status rows if media removal fails", async () => {
    const cleanupClient = createCleanupClient(
      [{ id: "status-with-media", media_path: "status/user/photo.jpg" }],
      [new Error("Storage unavailable")],
    );

    await expect(cleanupExpiredStatusMedia(cleanupClient.client)).rejects.toThrow(
      "Storage unavailable",
    );
    expect(cleanupClient.deleteRows).not.toHaveBeenCalled();
  });

  it("retries individual objects when a batch includes an already-missing file", async () => {
    const cleanupClient = createCleanupClient(
      [
        { id: "status-one", media_path: "status/user/one.jpg" },
        { id: "status-two", media_path: "status/user/two.jpg" },
      ],
      [new Error("Object not found"), null, new Error("Object not found")],
    );

    await expect(cleanupExpiredStatusMedia(cleanupClient.client)).resolves.toMatchObject({
      deletedStatuses: 2,
      processedMedia: 2,
      hasMore: false,
    });
    expect(cleanupClient.remove).toHaveBeenNthCalledWith(1, [
      "status/user/one.jpg",
      "status/user/two.jpg",
    ]);
    expect(cleanupClient.remove).toHaveBeenNthCalledWith(2, ["status/user/one.jpg"]);
    expect(cleanupClient.remove).toHaveBeenNthCalledWith(3, ["status/user/two.jpg"]);
  });
});
