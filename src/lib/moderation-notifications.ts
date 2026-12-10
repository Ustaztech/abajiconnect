import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAllowedAdminEmail } from "@/lib/admin-email";
import { createModerationEmail, sendResendEmail } from "@/lib/resend-email";

const NotificationInput = z.object({
  decision: z.enum(["approved", "rejected"]),
  listingId: z.string().uuid(),
  listingType: z.enum(["business", "artisan"]),
});

export const sendModerationNotification = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(NotificationInput)
  .handler(async ({ data, context }) => {
    assertAllowedAdminEmail(context.claims["email"]);
    const { data: isAdmin, error: roleError } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (roleError) throw new Error("Could not verify admin permission to send this notification.");
    if (!isAdmin) throw new Error("Only an administrator can send moderation notifications.");

    const apiKey = process.env["RESEND_API_KEY"];
    const from = process.env["RESEND_FROM_EMAIL"];
    if (!apiKey) throw new Error("Configure RESEND_API_KEY on the server to send email.");
    if (!from) throw new Error("Configure RESEND_FROM_EMAIL with a verified sender address.");

    let ownerId: string;
    let listingName: string;
    if (data.listingType === "business") {
      const { data: listing, error } = await context.supabase
        .from("businesses")
        .select("owner_id,name,review_status")
        .eq("id", data.listingId)
        .single();
      if (error) throw new Error("Could not load the moderated business listing.");
      if (listing.review_status !== data.decision) {
        throw new Error("The business decision changed. Refresh the admin panel and try again.");
      }
      ownerId = listing.owner_id;
      listingName = listing.name;
    } else {
      const { data: listing, error } = await context.supabase
        .from("artisans")
        .select("user_id,name,review_status")
        .eq("id", data.listingId)
        .single();
      if (error) throw new Error("Could not load the moderated artisan listing.");
      if (listing.review_status !== data.decision) {
        throw new Error("The artisan decision changed. Refresh the admin panel and try again.");
      }
      ownerId = listing.user_id;
      listingName = listing.name;
    }

    const { data: recipient, error: recipientError } = await context.supabase.rpc(
      "admin_get_user_email",
      { _user_id: ownerId },
    );
    if (recipientError) throw new Error("Could not securely resolve the listing owner's email.");
    if (!recipient) throw new Error("The listing owner's account has no email address.");

    const message = createModerationEmail({
      decision: data.decision,
      listingName,
      listingType: data.listingType,
    });
    await sendResendEmail({ ...message, to: recipient }, { apiKey, from });
    return { sent: true };
  });
