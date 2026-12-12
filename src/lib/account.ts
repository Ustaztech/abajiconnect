import { queryOptions, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export type Account = {
  id: string;
  email: string;
  name: string;
  about: string;
  ward: string;
  business: string;
  avatarUrl: string;
};

export type PrivacyVisibility = "everyone" | "contacts" | "nobody";
export type PrivacySettings = {
  profile_photo_visibility: PrivacyVisibility;
  status_visibility: PrivacyVisibility;
  chat_visibility: PrivacyVisibility;
};

export const DEFAULT_PRIVACY_SETTINGS: PrivacySettings = {
  profile_photo_visibility: "everyone",
  status_visibility: "everyone",
  chat_visibility: "everyone",
};

export const accountOptions = queryOptions({
  queryKey: ["account"],
  queryFn: async (): Promise<Account | false> => {
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (!user) return false;
    if (error) throw error;
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("name, about, ward, business, avatar_path")
      .eq("id", user.id)
      .single();
    if (profileError) throw profileError;
    let avatarUrl = "";
    if (profile.avatar_path) {
      const { data: avatar, error: avatarError } = await supabase.storage
        .from("profile-avatars")
        .createSignedUrl(profile.avatar_path, 300);
      if (avatarError) throw avatarError;
      avatarUrl = avatar.signedUrl;
    }
    return {
      id: user.id,
      email: user.email ?? "",
      avatarUrl,
      name: profile.name,
      about: profile.about,
      ward: profile.ward,
      business: profile.business,
    };
  },
  staleTime: 0,
  retry: false,
});

export function useAccount() {
  return useQuery(accountOptions).data ?? null;
}

function normalizedEmail(email: string) {
  const normalized = email.trim().toLowerCase();
  if (!EMAIL_RE.test(normalized)) throw new Error("Enter a valid email address.");
  return normalized;
}

export async function signUpWithPassword(
  email: string,
  password: string,
  profile: { name: string; about: string },
) {
  const normalized = normalizedEmail(email);
  if (password.length < 8) throw new Error("Choose a password with at least 8 characters.");
  const name = profile.name.trim();
  if (!name) throw new Error("Enter your name.");
  const { data, error } = await supabase.auth.signUp({
    email: normalized,
    password,
    options: { data: { name, about: profile.about.trim() } },
  });
  if (error) throw error;
  if (!data.session) {
    throw new Error(
      "Supabase still requires email confirmation. Turn off Confirm email in Authentication → Providers → Email, then try signing up again.",
    );
  }
}

export async function signInWithPassword(email: string, password: string) {
  const normalized = normalizedEmail(email);
  if (!password) throw new Error("Enter your password.");
  const { error } = await supabase.auth.signInWithPassword({ email: normalized, password });
  if (error) throw error;
}

export async function requestPasswordReset(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail(email), {
    redirectTo: `${window.location.origin}/reset-password`,
  });
  if (error) throw error;
}

export async function updateAccountPassword(password: string) {
  if (password.length < 8) throw new Error("Choose a password with at least 8 characters.");
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
}

export async function getPrivacySettings(): Promise<PrivacySettings> {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError) throw authError;
  if (!user) throw new Error("Please sign in again.");
  const { data, error } = await supabase
    .from("user_privacy")
    .select("profile_photo_visibility,status_visibility,chat_visibility")
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return DEFAULT_PRIVACY_SETTINGS;
  return {
    ...data,
    profile_photo_visibility: data.profile_photo_visibility === "nobody" ? "nobody" : "everyone",
  };
}

export async function savePrivacySettings(settings: PrivacySettings) {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError) throw authError;
  if (!user) throw new Error("Please sign in again.");
  const { error } = await supabase
    .from("user_privacy")
    .upsert({ user_id: user.id, ...settings }, { onConflict: "user_id" });
  if (error) throw error;
}

export async function saveProfile(profile: {
  name: string;
  about: string;
  ward?: string;
  business?: string;
}) {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error) throw error;
  if (!user) throw new Error("Please sign in again.");
  const name = profile.name.trim();
  if (!name) throw new Error("Enter your name.");
  const { data, error: updateError } = await supabase
    .from("profiles")
    .update({ ...profile, name, about: profile.about.trim() })
    .eq("id", user.id)
    .select("id")
    .single();
  if (updateError) throw updateError;
  if (!data) throw new Error("Your profile could not be saved.");
}
