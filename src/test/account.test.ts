import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  updateUser: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  createSignedUrl: vi.fn(),
  from: vi.fn(),
  select: vi.fn(),
  eq: vi.fn(),
  single: vi.fn(),
  maybeSingle: vi.fn(),
  update: vi.fn(),
  upsert: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getUser: mocks.getUser,
      signInWithPassword: mocks.signInWithPassword,
      signUp: mocks.signUp,
      updateUser: mocks.updateUser,
      resetPasswordForEmail: mocks.resetPasswordForEmail,
    },
    from: mocks.from,
    storage: {
      from: vi.fn(() => ({ createSignedUrl: mocks.createSignedUrl })),
    },
  },
}));
import {
  accountOptions,
  getPrivacySettings,
  requestPasswordReset,
  savePrivacySettings,
  saveProfile,
  signInWithPassword,
  signUpWithPassword,
  updateAccountPassword,
} from "@/lib/account";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.from.mockReturnValue(mocks);
  mocks.select.mockReturnValue(mocks);
  mocks.eq.mockReturnValue(mocks);
  mocks.update.mockReturnValue(mocks);
  mocks.upsert.mockResolvedValue({ error: null });
  mocks.createSignedUrl.mockResolvedValue({
    data: { signedUrl: "https://images.example/signed-avatar.jpg" },
    error: null,
  });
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
      data: {
        name: "Abaji Resident",
        about: "Local trader",
        ward: "Abaji",
        business: "",
        avatar_path: "owner-id/avatar.jpg",
      },
      error: null,
    });
    const queryFn = accountOptions.queryFn;
    if (typeof queryFn !== "function") throw new Error("Missing account query");
    expect(await queryFn({} as Parameters<typeof queryFn>[0])).toMatchObject({
      name: "Abaji Resident",
      about: "Local trader",
      avatarUrl: "https://images.example/signed-avatar.jpg",
    });
    expect(mocks.eq).toHaveBeenCalledWith("id", "owner-id");
    expect(mocks.createSignedUrl).toHaveBeenCalledWith("owner-id/avatar.jpg", 300);
  });
  it("only updates the signed-in account owner's name and about", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: { id: "owner-id" } }, error: null });
    mocks.single.mockResolvedValue({ data: { id: "owner-id" }, error: null });
    await saveProfile({ name: " Abaji Resident ", about: " Local trader " });
    expect(mocks.update).toHaveBeenCalledWith({ name: "Abaji Resident", about: "Local trader" });
    expect(mocks.eq).toHaveBeenCalledWith("id", "owner-id");
  });
  it("refuses profile writes without an authenticated session", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: null });
    await expect(saveProfile({ name: "Resident", about: "Trader" })).rejects.toThrow(
      "Please sign in again.",
    );
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it("requests password recovery without revealing whether the email is registered", async () => {
    mocks.resetPasswordForEmail.mockResolvedValue({ error: null });
    await requestPasswordReset(" Resident@Example.com ");
    expect(mocks.resetPasswordForEmail).toHaveBeenCalledWith("resident@example.com", {
      redirectTo: `${window.location.origin}/reset-password`,
    });
  });
  it("requires a minimum length when changing the account password", async () => {
    await expect(updateAccountPassword("short")).rejects.toThrow(
      "Choose a password with at least 8 characters.",
    );
    expect(mocks.updateUser).not.toHaveBeenCalled();
    mocks.updateUser.mockResolvedValue({ error: null });
    await updateAccountPassword("strong-pass-123");
    expect(mocks.updateUser).toHaveBeenCalledWith({ password: "strong-pass-123" });
  });
  it("uses the current privacy defaults until a user saves preferences", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: { id: "owner-id" } }, error: null });
    mocks.maybeSingle.mockResolvedValue({ data: null, error: null });
    await expect(getPrivacySettings()).resolves.toEqual({
      profile_photo_visibility: "everyone",
      status_visibility: "everyone",
      chat_visibility: "everyone",
    });
    await savePrivacySettings({
      profile_photo_visibility: "contacts",
      status_visibility: "nobody",
      chat_visibility: "contacts",
    });
    expect(mocks.upsert).toHaveBeenCalledWith(
      {
        user_id: "owner-id",
        profile_photo_visibility: "contacts",
        status_visibility: "nobody",
        chat_visibility: "contacts",
      },
      { onConflict: "user_id" },
    );
  });
  it("keeps profile photos visible for legacy contacts-only settings", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: { id: "owner-id" } }, error: null });
    mocks.maybeSingle.mockResolvedValue({
      data: {
        profile_photo_visibility: "contacts",
        status_visibility: "contacts",
        chat_visibility: "everyone",
      },
      error: null,
    });
    await expect(getPrivacySettings()).resolves.toEqual({
      profile_photo_visibility: "everyone",
      status_visibility: "contacts",
      chat_visibility: "everyone",
    });
  });
});
