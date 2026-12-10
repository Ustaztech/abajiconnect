import { describe, expect, it } from "vitest";
import { ADMIN_EMAIL, assertAllowedAdminEmail, isAllowedAdminEmail } from "@/lib/admin-email";

describe("admin email access", () => {
  it("accepts only the configured email, case-insensitively", () => {
    expect(isAllowedAdminEmail(`  ${ADMIN_EMAIL.toUpperCase()} `)).toBe(true);
    expect(isAllowedAdminEmail("other@example.com")).toBe(false);
    expect(isAllowedAdminEmail(undefined)).toBe(false);
  });

  it("rejects privileged actions for any other account", () => {
    expect(() => assertAllowedAdminEmail("other@example.com")).toThrow(ADMIN_EMAIL);
  });
});
