import { describe, expect, it } from "vitest";
import { isOwnedBusinessMediaPath } from "@/lib/business-media-signing";

describe("business media preview paths", () => {
  const userId = "d2719b12-7d3e-4d4a-ae01-6154dd44ef8a";
  const businessId = "43c6392d-6484-4a2a-a804-2c38a73449ed";
  const imageId = "7465cb68-bbef-4438-a99b-b9339c1b3392";

  it("accepts a JPEG path scoped to the signed-in owner and business", () => {
    expect(
      isOwnedBusinessMediaPath(userId, businessId, `${userId}/${businessId}/logo/${imageId}.jpg`),
    ).toBe(true);
  });

  it("rejects another owner's path and path traversal", () => {
    expect(
      isOwnedBusinessMediaPath(userId, businessId, `other/${businessId}/logo/${imageId}.jpg`),
    ).toBe(false);
    expect(
      isOwnedBusinessMediaPath(
        userId,
        businessId,
        `${userId}/${businessId}/logo/../${imageId}.jpg`,
      ),
    ).toBe(false);
    expect(
      isOwnedBusinessMediaPath(
        userId,
        businessId,
        `${userId}/${businessId}/unknown/${imageId}.jpg`,
      ),
    ).toBe(false);
  });
});
