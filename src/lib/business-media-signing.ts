import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const Input = z.object({
  businessId: z.string().uuid(),
  path: z.string().min(1).max(512),
});

export function isOwnedBusinessMediaPath(userId: string, businessId: string, path: string) {
  const [owner, business, folder, filename, ...extra] = path.split("/");
  return (
    owner === userId &&
    business === businessId &&
    (folder === "logo" || folder === "products") &&
    /^[0-9a-f-]{36}\.jpg$/i.test(filename ?? "") &&
    extra.length === 0
  );
}

export const signBusinessMediaPreview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(Input)
  .handler(async ({ data, context }) => {
    if (!isOwnedBusinessMediaPath(context.userId, data.businessId, data.path)) {
      throw new Error("This picture path does not belong to your account and business.");
    }

    const { data: business, error: businessError } = await context.supabase
      .from("businesses")
      .select("id")
      .eq("id", data.businessId)
      .eq("owner_id", context.userId)
      .maybeSingle();
    if (businessError) throw businessError;
    if (!business) throw new Error("Only the business owner can preview its pictures.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: signed, error: signingError } = await supabaseAdmin.storage
      .from("business-catalog-media")
      .createSignedUrl(data.path, 3600);
    if (signingError) throw signingError;
    return { signedUrl: signed.signedUrl };
  });
