import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

const BATCH_SIZE = 100;
const MAX_BATCHES_PER_RUN = 10;

function isMissingStorageObject(error: Error) {
  return /object not found/i.test(error.message);
}

async function removeExpiredMedia(supabase: SupabaseClient<Database>, paths: string[]) {
  const bucket = supabase.storage.from("community-media");
  const { error } = await bucket.remove(paths);
  if (!error) return;
  if (!isMissingStorageObject(error)) throw error;

  for (const path of paths) {
    const { error: singleError } = await bucket.remove([path]);
    if (singleError && !isMissingStorageObject(singleError)) throw singleError;
  }
}

export async function cleanupExpiredStatusMedia(supabase: SupabaseClient<Database>) {
  let deletedStatuses = 0;
  let processedMedia = 0;

  for (let batchNumber = 0; batchNumber < MAX_BATCHES_PER_RUN; batchNumber += 1) {
    const { data: statuses, error: selectError } = await supabase
      .from("status_updates")
      .select("id,media_path")
      .lte("expires_at", new Date().toISOString())
      .order("expires_at", { ascending: true })
      .limit(BATCH_SIZE);
    if (selectError) throw selectError;
    if (!statuses.length) return { deletedStatuses, processedMedia, hasMore: false };

    const mediaPaths = statuses.flatMap((status) => (status.media_path ? [status.media_path] : []));
    if (mediaPaths.length) {
      await removeExpiredMedia(supabase, mediaPaths);
      processedMedia += mediaPaths.length;
    }

    const { data: deleted, error: deleteError } = await supabase
      .from("status_updates")
      .delete()
      .in(
        "id",
        statuses.map((status) => status.id),
      )
      .select("id");
    if (deleteError) throw deleteError;
    deletedStatuses += deleted.length;
  }

  return { deletedStatuses, processedMedia, hasMore: true };
}
