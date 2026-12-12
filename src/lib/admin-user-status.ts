import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { isAllowedAdminEmail } from "@/lib/admin-email";

export const setAdminUserActive = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(
    z.object({
      userId: z.string().uuid(),
      active: z.boolean(),
    }),
  )
  .handler(async ({ data, context }) => {
    const { data: isAdmin, error: roleError } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (roleError) throw new Error("Could not verify administrator access.");
    if (!isAdmin) throw new Error("Only an administrator can manage user accounts.");
    if (data.userId === context.userId && !data.active) {
      throw new Error("You cannot deactivate the account you are using.");
    }

    const { data: email, error: emailError } = await context.supabase.rpc("admin_get_user_email", {
      _user_id: data.userId,
    });
    if (emailError) throw new Error("Could not find that account.");
    if (!email) throw new Error("That account could not be found.");
    if (isAllowedAdminEmail(email) && !data.active) {
      throw new Error("The primary administrator account cannot be deactivated.");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.updateUserById(data.userId, {
      ban_duration: data.active ? "none" : "876000h",
    });
    if (error) throw error;

    return { active: data.active };
  });
