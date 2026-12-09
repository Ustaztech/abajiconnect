import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const MAX_DATA_URL_LENGTH = 2_800_000;
const JPEG_PREFIX = "data:image/jpeg;base64,";

function decodeJpeg(dataUrl: string) {
  let binary: string;
  try {
    binary = atob(dataUrl.slice(JPEG_PREFIX.length));
  } catch {
    throw new Error("The selected photo could not be decoded.");
  }

  if (binary.length > MAX_IMAGE_BYTES) {
    throw new Error("The compressed photo must be 2 MB or smaller.");
  }

  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);

  if (
    bytes.length < 4 ||
    bytes[0] !== 0xff ||
    bytes[1] !== 0xd8 ||
    bytes[2] !== 0xff ||
    bytes[bytes.length - 2] !== 0xff ||
    bytes[bytes.length - 1] !== 0xd9
  ) {
    throw new Error("The selected file is not a valid JPEG image.");
  }

  return bytes;
}

export const uploadAvatar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(
    z.object({
      dataUrl: z
        .string()
        .max(MAX_DATA_URL_LENGTH)
        .regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/),
    }),
  )
  .handler(async ({ data, context }) => {
    const bytes = decodeJpeg(data.dataUrl);
    const bucket = context.supabase.storage.from("profile-avatars");
    const key = `${context.userId}/avatar.jpg`;
    const { error } = await bucket.upload(key, bytes, {
      contentType: "image/jpeg",
      cacheControl: "60",
      upsert: true,
    });
    if (error) throw error;

    const { error: profileError } = await context.supabase
      .from("profiles")
      .update({ avatar_path: key })
      .eq("id", context.userId)
      .select("id")
      .single();
    if (profileError) throw profileError;

    const { data: avatar, error: signedUrlError } = await bucket.createSignedUrl(key, 300);
    if (signedUrlError) throw signedUrlError;
    return { url: avatar.signedUrl };
  });
