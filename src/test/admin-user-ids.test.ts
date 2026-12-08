import { describe, expect, it } from "vitest";
import { parseAdminUserIds } from "@/lib/admin-user-ids";

describe("parseAdminUserIds", () => {
  it("accepts a comma-separated list of Supabase UUIDs", () => {
    expect(
      parseAdminUserIds(
        "  AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA, bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb ",
      ),
    ).toEqual(
      new Set(["aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"]),
    );
  });

  it("returns no admins when the variable is unset or blank", () => {
    expect(parseAdminUserIds(undefined)).toEqual(new Set());
    expect(parseAdminUserIds("  ")).toEqual(new Set());
  });

  it("rejects email addresses and malformed IDs", () => {
    expect(() => parseAdminUserIds("admin@example.com")).toThrow(
      "Supabase user UUIDs, not email addresses",
    );
    expect(() => parseAdminUserIds("not-a-uuid")).toThrow("ADMIN_USER_IDS");
  });
});
