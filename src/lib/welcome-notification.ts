import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createWelcomeEmail, sendResendEmail } from "@/lib/resend-email";

export const sendWelcomeNotification = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(z.object({}))
  .handler(async ({ context }) => {
    const recipient = context.claims["email"];
    if (typeof recipient !== "string" || !recipient.trim()) {
      throw new Error("Your account does not have an email address.");
    }

    const { data: profile, error: profileError } = await context.supabase
      .from("profiles")
      .select("created_at")
      .eq("id", context.userId)
      .single();
    if (profileError) throw new Error("Could not verify when this account was created.");

    const createdAt = Date.parse(profile.created_at);
    const accountAge = Date.now() - createdAt;
    if (
      !Number.isFinite(createdAt) ||
      accountAge < -5 * 60 * 1000 ||
      accountAge > 24 * 60 * 60 * 1000
    ) {
      throw new Error("Welcome emails are available during the first 24 hours after signup.");
    }

    const apiKey = process.env["RESEND_API_KEY"];
    const from = process.env["RESEND_FROM_EMAIL"];
    const configuredAppUrl = process.env["PUBLIC_APP_URL"];
    if (!apiKey) throw new Error("Welcome email delivery is not configured.");
    if (!from) throw new Error("Welcome email delivery is not configured.");
    if (!configuredAppUrl) throw new Error("Welcome email delivery is not configured.");

    const appUrl = new URL(configuredAppUrl);
    if (appUrl.protocol !== "https:" && appUrl.hostname !== "localhost") {
      throw new Error("The public app URL must use HTTPS.");
    }

    await sendResendEmail(
      { ...createWelcomeEmail(appUrl.origin), to: recipient },
      { apiKey, from, idempotencyKey: `welcome-user/${context.userId}` },
    );
    return { sent: true };
  });
