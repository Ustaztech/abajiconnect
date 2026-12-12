import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAccount } from "@/lib/account";

export function useAdminManagementAccess() {
  const account = useAccount();
  const eligible = Boolean(account && typeof account === "object");
  const { data: isAdmin } = useQuery({
    queryKey: ["admin-management-access", account && account.id],
    enabled: eligible,
    retry: false,
    staleTime: 30_000,
    queryFn: async () => {
      if (!account || typeof account !== "object") return false;
      const [admin, moderator] = await Promise.all([
        supabase.rpc("has_role", {
          _user_id: account.id,
          _role: "admin",
        }),
        supabase.rpc("has_role", {
          _user_id: account.id,
          _role: "moderator",
        }),
      ]);
      if (admin.error) throw admin.error;
      if (moderator.error) throw moderator.error;
      return admin.data || moderator.data;
    },
  });
  return eligible && isAdmin === true;
}
