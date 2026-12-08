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
    const {
      R2_ACCOUNT_ID,
      R2_ACCESS_KEY_ID,
      R2_SECRET_ACCESS_KEY,
      R2_BUCKET_NAME,
      R2_PUBLIC_BASE_URL,
    } = process.env;
    if (
      !R2_ACCOUNT_ID ||
      !R2_ACCESS_KEY_ID ||
      !R2_SECRET_ACCESS_KEY ||
      !R2_BUCKET_NAME ||
      !R2_PUBLIC_BASE_URL
    ) {
      const missing = [
        ...(!R2_ACCOUNT_ID ? ["R2_ACCOUNT_ID"] : []),
        ...(!R2_ACCESS_KEY_ID ? ["R2_ACCESS_KEY_ID"] : []),
        ...(!R2_SECRET_ACCESS_KEY ? ["R2_SECRET_ACCESS_KEY"] : []),
        ...(!R2_BUCKET_NAME ? ["R2_BUCKET_NAME"] : []),
        ...(!R2_PUBLIC_BASE_URL ? ["R2_PUBLIC_BASE_URL"] : []),
      ];
      throw new Error(`Profile photo storage is not configured. Missing: ${missing.join(", ")}.`);
    }

    const publicBase = new URL(R2_PUBLIC_BASE_URL);
    if (publicBase.protocol !== "https:" || publicBase.username || publicBase.password) {
      throw new Error("R2_PUBLIC_BASE_URL must be a public HTTPS URL.");
    }

    const [{ PutObjectCommand, S3Client }, { FetchHttpHandler }] = await Promise.all([
      import("@aws-sdk/client-s3"),
      import("@smithy/fetch-http-handler"),
    ]);
    const client = new S3Client({
      region: "auto",
      endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      forcePathStyle: true,
      credentials: {
        accessKeyId: R2_ACCESS_KEY_ID,
        secretAccessKey: R2_SECRET_ACCESS_KEY,
      },
      requestHandler: new FetchHttpHandler(),
    });

    const key = `${context.userId}/avatar.jpg`;
    await client.send(
      new PutObjectCommand({
        Bucket: R2_BUCKET_NAME,
        Key: key,
        Body: bytes,
        ContentType: "image/jpeg",
        CacheControl: "public, max-age=3600",
      }),
    );

    const imagePath = key.split("/").map(encodeURIComponent).join("/");
    const base = R2_PUBLIC_BASE_URL.replace(/\/+$/, "");
    return { url: `${base}/${imagePath}?v=${Date.now()}` };
  });
