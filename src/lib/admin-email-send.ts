import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAllowedAdminEmail } from "@/lib/admin-email";
import { createAdminEmail, getResendConfig, sendResendEmail } from "@/lib/resend-email";

const AdminEmailInput = z.object({
  recipient: z.string().trim().email().max(254),
  subject: z.string().trim().min(1).max(160),
  body: z.string().trim().min(1).max(10_000),
});

export const sendAdminEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(AdminEmailInput)
  .handler(async ({ data, context }) => {
    assertAllowedAdminEmail(context.claims["email"]);
    const { data: isAdmin, error: roleError } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (roleError) throw new Error("Could not verify admin permission to send email.");
    if (!isAdmin) throw new Error("Only an administrator can send email.");

    const { apiKey, from } = getResendConfig();
    const message = createAdminEmail({ subject: data.subject, text: data.body });
    await sendResendEmail(
      { ...message, to: data.recipient },
      {
        apiKey,
        from,
        idempotencyKey: `admin-email/${context.userId}/${crypto.randomUUID()}`,
      },
    );
    return { sent: true, recipient: data.recipient };
  });
