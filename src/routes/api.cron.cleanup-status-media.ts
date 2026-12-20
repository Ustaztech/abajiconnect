import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
import { cleanupExpiredStatusMedia } from "@/lib/status-media-cleanup";

export const Route = createFileRoute("/api/cron/cleanup-status-media")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const authResponse = await authenticateCronRequest(request);
        if (authResponse) return authResponse;

        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const result = await cleanupExpiredStatusMedia(supabaseAdmin);
          return Response.json(result);
        } catch (error) {
          console.error("Expired status media cleanup failed.", error);
          return Response.json({ error: "Expired status media cleanup failed." }, { status: 500 });
        }
      },
    },
  },
});
