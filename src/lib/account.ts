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
      .select("name, about, ward, business")
      .eq("id", user.id)
      .single();
    if (profileError) throw profileError;
    const avatarUrl =
      typeof user.user_metadata?.["avatar_url"] === "string"
        ? user.user_metadata["avatar_url"]
        : "";
    return { id: user.id, email: user.email ?? "", avatarUrl, ...profile };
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

export async function saveAvatarUrl(avatarUrl: string) {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error) throw error;
  if (!user) throw new Error("Please sign in again.");
  const { error: updateError } = await supabase.auth.updateUser({
    data: { avatar_url: avatarUrl },
  });
  if (updateError) throw updateError;
}
