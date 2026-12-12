import path from "path";

/** Writable directory for local JSON fallback (dev / without D1). */
export function getDataDir(): string {
  if (process.env.PHO_KENTISH_DATA_DIR) {
    return process.env.PHO_KENTISH_DATA_DIR;
  }

  // Cloudflare Workers (and similar) only allow writes under /tmp
  if (isCloudflareRuntime()) {
    return path.join("/tmp", "pho-kentish-data");
  }

  return path.join(process.cwd(), ".data");
}

export function isServerlessRuntime(): boolean {
  return isCloudflareRuntime();
}

/** True when running inside Cloudflare Workers / OpenNext. */
export function isCloudflareRuntime(): boolean {
  return Boolean(
    process.env.CF_PAGES ||
      process.env.CLOUDFLARE_ENV ||
      process.env.NEXT_PUBLIC_SITE_URL?.includes("workers.dev") ||
      typeof (globalThis as { WebSocketPair?: unknown }).WebSocketPair !==
        "undefined",
  );
}
