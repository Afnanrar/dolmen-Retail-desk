import { defineCloudflareConfig } from '@opennextjs/cloudflare';

/**
 * OpenNext Cloudflare configuration for Dolmen Mall Lahore – Retail Desk.
 *
 * Security & Caching Posture:
 *   - All authenticated pages (/admin/*, /ba/*), API routes, customer records,
 *     and Admin CSV exports are strictly dynamic and MUST NOT be cached.
 *   - Incremental cache, tag cache, queue, and cache interception are disabled
 *     ("dummy" / false), removing any R2/KV caching dependency while ensuring
 *     every request reflects live Supabase PostgreSQL state and RLS checks.
 *   - routePreloadingBehavior: "none" minimizes cold-start CPU usage on Workers.
 */
export default defineCloudflareConfig({
  incrementalCache: 'dummy',
  tagCache: 'dummy',
  queue: 'dummy',
  enableCacheInterception: false,
  routePreloadingBehavior: 'none',
});
