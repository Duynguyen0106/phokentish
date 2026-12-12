/**
 * Cloudflare Worker entry: OpenNext fetch handler + cron for booking reminders.
 * Built artifacts under `.open-next/` must exist (`npm run deploy` builds them first).
 */
import worker from "./.open-next/worker.js";

export {
  DOQueueHandler,
  DOShardedTagCache,
  BucketCachePurge,
} from "./.open-next/worker.js";

export default {
  fetch: worker.fetch.bind(worker),

  async scheduled(_controller, env, ctx) {
    const base = (
      env.NEXT_PUBLIC_SITE_URL ||
      "https://phokentish.duydichdanh.workers.dev"
    ).replace(/\/$/, "");
    const headers = {};
    if (env.CRON_SECRET) {
      headers.Authorization = `Bearer ${env.CRON_SECRET}`;
    }

    ctx.waitUntil(
      fetch(`${base}/api/cron/reminders`, { headers }).then(async (res) => {
        if (!res.ok) {
          console.error(
            "[cron:reminders]",
            res.status,
            await res.text().catch(() => ""),
          );
        }
      }),
    );
  },
};
