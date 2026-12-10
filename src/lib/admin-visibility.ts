import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAccount } from "@/lib/account";
import { isAllowedAdminEmail } from "@/lib/admin-email";

export function useAdminManagementAccess() {
  const account = useAccount();
  const eligible = Boolean(account && isAllowedAdminEmail(account.email));
  const { data: isAdmin } = useQuery({
    queryKey: ["admin-management-access", account && account.id],
    enabled: eligible,
    retry: false,
    staleTime: 30_000,
    queryFn: async () => {
      if (!account || typeof account !== "object") return false;
      const { data, error } = await supabase.rpc("has_role", {
        _user_id: account.id,
        _role: "admin",
      });
      if (error) throw error;
      return data;
    },
  });
  return eligible && isAdmin === true;
}
