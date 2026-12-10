import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAllowedAdminEmail } from "@/lib/admin-email";
import { createEmailTest, sendResendEmail } from "@/lib/resend-email";

export const sendAdminEmailTest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(z.object({}))
  .handler(async ({ context }) => {
    const recipient = context.claims["email"];
    if (typeof recipient !== "string") {
      throw new Error("Your account does not have an email address.");
    }
    assertAllowedAdminEmail(recipient);

    const { data: isAdmin, error: roleError } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (roleError) throw new Error("Could not verify admin permission to test email delivery.");
    if (!isAdmin) throw new Error("Only an administrator can test email delivery.");

    const apiKey = process.env["RESEND_API_KEY"];
    const from = process.env["RESEND_FROM_EMAIL"];
    const configuredAppUrl = process.env["PUBLIC_APP_URL"];
    if (!apiKey || !from || !configuredAppUrl) {
      throw new Error(
        "Configure RESEND_API_KEY, RESEND_FROM_EMAIL, and PUBLIC_APP_URL on the server.",
      );
    }

    const appUrl = new URL(configuredAppUrl);
    if (appUrl.protocol !== "https:" && appUrl.hostname !== "localhost") {
      throw new Error("PUBLIC_APP_URL must use HTTPS.");
    }

    await sendResendEmail(
      { ...createEmailTest(appUrl.origin), to: recipient },
      {
        apiKey,
        from,
        idempotencyKey: `admin-email-test/${context.userId}/${crypto.randomUUID()}`,
      },
    );
    return { sent: true, recipient };
  });
