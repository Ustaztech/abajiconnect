import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  updateUser: vi.fn(),
  from: vi.fn(),
  select: vi.fn(),
  eq: vi.fn(),
  single: vi.fn(),
  update: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getUser: mocks.getUser,
      signInWithPassword: mocks.signInWithPassword,
      signUp: mocks.signUp,
      updateUser: mocks.updateUser,
    },
    from: mocks.from,
  },
}));
import {
  accountOptions,
  saveAvatarUrl,
  saveProfile,
  signInWithPassword,
  signUpWithPassword,
} from "@/lib/account";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.from.mockReturnValue(mocks);
  mocks.select.mockReturnValue(mocks);
  mocks.eq.mockReturnValue(mocks);
  mocks.update.mockReturnValue(mocks);
});

describe("Supabase email and password accounts", () => {
  it("creates an account without requesting email confirmation", async () => {
    mocks.signUp.mockResolvedValue({
      data: { session: { access_token: "session-token" }, user: { id: "owner-id" } },
      error: null,
    });
    await signUpWithPassword("  Resident@Example.com ", "secure-pass-123", {
      name: "Abaji Resident",
      about: "Local trader",
    });
    expect(mocks.signUp).toHaveBeenCalledWith({
      email: "resident@example.com",
      password: "secure-pass-123",
      options: { data: { name: "Abaji Resident", about: "Local trader" } },
    });
  });
  it("reports when Supabase still requires email confirmation", async () => {
    mocks.signUp.mockResolvedValue({
      data: { session: null, user: { id: "owner-id" } },
      error: null,
    });
    await expect(
      signUpWithPassword("resident@example.com", "secure-pass-123", {
        name: "Resident",
        about: "",
      }),
    ).rejects.toThrow("Supabase still requires email confirmation");
  });
  it("signs in with a normalized email and password", async () => {
    mocks.signInWithPassword.mockResolvedValue({
      data: { session: { access_token: "session-token" }, user: { id: "owner-id" } },
      error: null,
    });
    await signInWithPassword(" Resident@Example.com ", "secure-pass-123");
    expect(mocks.signInWithPassword).toHaveBeenCalledWith({
      email: "resident@example.com",
      password: "secure-pass-123",
    });
  });
  it("does not trust the old local account as a signed-in session", async () => {
    localStorage.setItem(
      "abaji.account",
      JSON.stringify({ email: "resident@example.com", name: "Resident" }),
    );
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: null });
    const queryFn = accountOptions.queryFn;
    if (typeof queryFn !== "function") throw new Error("Missing account query");
    expect(await queryFn({} as Parameters<typeof queryFn>[0])).toBe(false);
    expect(mocks.from).not.toHaveBeenCalled();
    localStorage.removeItem("abaji.account");
  });
  it("reads name and about from the signed-in owner's shared profile", async () => {
    mocks.getUser.mockResolvedValue({
      data: { user: { id: "owner-id", email: "resident@example.com" } },
      error: null,
    });
    mocks.single.mockResolvedValue({
      data: { name: "Abaji Resident", about: "Local trader", ward: "Abaji", business: "" },
      error: null,
    });
    mocks.getUser.mockResolvedValue({
      data: {
        user: {
          id: "owner-id",
          email: "resident@example.com",
          user_metadata: { avatar_url: "https://images.example/avatar.jpg" },
        },
      },
      error: null,
    });
    const queryFn = accountOptions.queryFn;
    if (typeof queryFn !== "function") throw new Error("Missing account query");
    expect(await queryFn({} as Parameters<typeof queryFn>[0])).toMatchObject({
      name: "Abaji Resident",
      about: "Local trader",
      avatarUrl: "https://images.example/avatar.jpg",
    });
    expect(mocks.eq).toHaveBeenCalledWith("id", "owner-id");
  });
  it("only updates the signed-in account owner's name and about", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: { id: "owner-id" } }, error: null });
    mocks.single.mockResolvedValue({ data: { id: "owner-id" }, error: null });
    await saveProfile({ name: " Abaji Resident ", about: " Local trader " });
    expect(mocks.update).toHaveBeenCalledWith({ name: "Abaji Resident", about: "Local trader" });
    expect(mocks.eq).toHaveBeenCalledWith("id", "owner-id");
  });
  it("saves the avatar URL to the signed-in Supabase user's metadata", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: { id: "owner-id" } }, error: null });
    mocks.updateUser.mockResolvedValue({
      data: {
        user: {
          id: "owner-id",
          user_metadata: { avatar_url: "https://images.example/avatar.jpg" },
        },
      },
      error: null,
    });
    await saveAvatarUrl("https://images.example/avatar.jpg");
    expect(mocks.updateUser).toHaveBeenCalledWith({
      data: { avatar_url: "https://images.example/avatar.jpg" },
    });
  });
  it("refuses avatar metadata writes without a signed-in user", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: null });
    await expect(saveAvatarUrl("https://images.example/avatar.jpg")).rejects.toThrow(
      "Please sign in again.",
    );
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });
  it("refuses profile writes without an authenticated session", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: null });
    await expect(saveProfile({ name: "Resident", about: "Trader" })).rejects.toThrow(
      "Please sign in again.",
    );
    expect(mocks.update).not.toHaveBeenCalled();
  });
});
