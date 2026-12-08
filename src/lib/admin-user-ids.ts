const SUPABASE_USER_ID_RE = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export function parseAdminUserIds(value: string | undefined): Set<string> {
  if (!value?.trim()) return new Set();

  const ids = value.split(",").map((id) => id.trim().toLowerCase());
  if (ids.some((id) => !SUPABASE_USER_ID_RE.test(id))) {
    throw new Error(
      "ADMIN_USER_IDS must be a comma-separated list of Supabase user UUIDs, not email addresses.",
    );
  }
  return new Set(ids);
}
