import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAllowedAdminEmail } from "@/lib/admin-email";

export const sendAdminPasswordReset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(z.object({ userId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    assertAllowedAdminEmail(context.claims["email"]);
    const { data: isAdmin, error: roleError } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (roleError) throw new Error("Could not verify admin permission to reset this password.");
    if (!isAdmin) throw new Error("Only an administrator can request a password reset.");

    const { data: email, error: emailError } = await context.supabase.rpc("admin_get_user_email", {
      _user_id: data.userId,
    });
    if (emailError) throw new Error("Could not securely resolve this account's email.");
    if (!email) throw new Error("This account does not have an email address.");

    const configuredAppUrl = process.env["PUBLIC_APP_URL"];
    if (!configuredAppUrl) {
      throw new Error("Configure PUBLIC_APP_URL on the server before sending password resets.");
    }
    const appUrl = new URL(configuredAppUrl);
    if (appUrl.protocol !== "https:" && appUrl.hostname !== "localhost") {
      throw new Error("PUBLIC_APP_URL must use HTTPS.");
    }
    const redirectTo = new URL("/reset-password", appUrl).toString();
    const { error: resetError } = await context.supabase.auth.resetPasswordForEmail(email, {
      redirectTo,
    });
    if (resetError) throw resetError;
    return { sent: true };
  });
