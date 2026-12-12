import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ADMIN_EMAIL, isAllowedAdminEmail } from "@/lib/admin-email";

export type AdminRole = "admin" | "moderator";
export type AdminAccess =
  | { state: "authorized"; role: AdminRole }
  | { state: "denied" }
  | { state: "unconfigured"; message: string };

async function hasRole(userId: string, role: AdminRole): Promise<boolean | undefined> {
  const supabaseUrl = process.env["SUPABASE_URL"];
  const publishableKey = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!supabaseUrl || !publishableKey) {
    throw new Error("Supabase server configuration is incomplete.");
  }

  const authorization = getRequest().headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) {
    throw new Error("An authenticated session is required to check admin access.");
  }

  const response = await fetch(`${supabaseUrl.replace(/\/+$/, "")}/rest/v1/rpc/has_role`, {
    method: "POST",
    headers: {
      apikey: publishableKey,
      authorization,
      "content-type": "application/json",
    },
    body: JSON.stringify({ _user_id: userId, _role: role }),
  });
  const body = await response.text();
  if (response.status === 404 || body.includes("PGRST202")) return undefined;
  if (!response.ok) {
    throw new Error(`Admin role check failed (${response.status}): ${body.slice(0, 240)}`);
  }

  let result: unknown;
  try {
    result = JSON.parse(body);
  } catch {
    throw new Error("The admin role service returned an invalid response.");
  }
  if (typeof result !== "boolean") {
    throw new Error("The admin role service returned an invalid response.");
  }
  return result;
}

export const checkAdminAccess = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AdminAccess> => {
    const admin = await hasRole(context.userId, "admin");
    if (admin === undefined) {
      return isAllowedAdminEmail(context.claims["email"])
        ? {
            state: "unconfigured",
            message: `Admin access is not configured. Apply the admin setup migration for ${ADMIN_EMAIL}.`,
          }
        : { state: "denied" };
    }
    if (admin) return { state: "authorized", role: "admin" };

    const moderator = await hasRole(context.userId, "moderator");
    if (moderator) return { state: "authorized", role: "moderator" };

    if (isAllowedAdminEmail(context.claims["email"])) {
      return {
        state: "unconfigured",
        message: `Admin access is not configured. Grant ${ADMIN_EMAIL} the administrator role.`,
      };
    }

    return {
      state: "denied",
    };
  });
