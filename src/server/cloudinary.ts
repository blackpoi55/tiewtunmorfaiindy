import { createHash } from "node:crypto";

export type CloudinaryConfig = { cloudName: string; apiKey: string; apiSecret: string };

/** Parses `cloudinary://<api_key>:<api_secret>@<cloud_name>` (the "API environment variable" from the dashboard). */
export function parseCloudinaryUrl(url: string | undefined): CloudinaryConfig | null {
  if (!url) return null;
  const m = /^cloudinary:\/\/([^:]+):([^@]+)@([^/?#]+)/.exec(url.trim().replace(/^CLOUDINARY_URL=/, ""));
  if (!m) return null;
  return { apiKey: decodeURIComponent(m[1]), apiSecret: decodeURIComponent(m[2]), cloudName: m[3] };
}

/** Cloudinary signed-upload signature: sha1 of the sorted `k=v&...` params followed by the API secret. */
export function signParams(params: Record<string, string | number>, apiSecret: string): string {
  const toSign = Object.keys(params)
    .filter((k) => params[k] !== "" && params[k] !== undefined)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  return createHash("sha1").update(toSign + apiSecret).digest("hex");
}

/** Uploads an image and returns its https URL. Menu photos get automatic format/quality on delivery. */
export async function uploadToCloudinary(cfg: CloudinaryConfig, file: File, folder: string, publicId: string): Promise<string> {
  const timestamp = Math.floor(Date.now() / 1000);
  const params = { folder, public_id: publicId, timestamp };
  const form = new FormData();
  form.append("file", file);
  form.append("api_key", cfg.apiKey);
  form.append("timestamp", String(timestamp));
  form.append("folder", folder);
  form.append("public_id", publicId);
  form.append("signature", signParams(params, cfg.apiSecret));

  const res = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cfg.cloudName)}/image/upload`, { method: "POST", body: form });
  const json = (await res.json().catch(() => null)) as { secure_url?: string; error?: { message?: string } } | null;
  if (!res.ok || !json?.secure_url) throw new Error(json?.error?.message ?? `Cloudinary upload failed (${res.status})`);
  return json.secure_url;
}

/** Adds on-the-fly optimisation (AVIF/WebP, auto quality, max width) to a Cloudinary delivery URL. */
export function optimisedUrl(url: string, width = 1000): string {
  return url.replace("/image/upload/", `/image/upload/f_auto,q_auto,c_limit,w_${width}/`);
}
