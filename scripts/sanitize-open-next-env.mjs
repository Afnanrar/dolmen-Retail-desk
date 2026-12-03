#!/usr/bin/env node
/**
 * Post-Build Secret Sanitizer for OpenNext Cloudflare Output
 *
 * `@opennextjs/cloudflare` compiles local `.env*` files into
 * `.open-next/cloudflare/next-env.mjs` during `opennextjs-cloudflare build`.
 * If a developer builds locally while `.env.local` exists on disk, server-only
 * secrets would otherwise be embedded inside `.open-next/cloudflare/next-env.mjs`.
 *
 * This script strips every non-`NEXT_PUBLIC_*` variable from
 * `.open-next/cloudflare/next-env.mjs` immediately after `cf:build`, guaranteeing
 * that server-only secrets (`SUPABASE_SERVICE_ROLE_KEY`, `CNIC_ENCRYPTION_KEY`,
 * `APP_HMAC_SECRET`, etc.) are NEVER present in build output and MUST be
 * provided exclusively via Cloudflare Workers Runtime Secrets (or `.dev.vars`
 * during local preview).
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const nextEnvPath = path.resolve(
  process.cwd(),
  '.open-next/cloudflare/next-env.mjs'
);

if (!fs.existsSync(nextEnvPath)) {
  console.log('sanitize-open-next-env: next-env.mjs not found; skipping.');
  process.exit(0);
}

const mod = await import(`${pathToFileURL(nextEnvPath).href}?t=${Date.now()}`);

function keepOnlyPublicVars(obj) {
  const safe = {};
  let stripped = 0;
  for (const [k, v] of Object.entries(obj || {})) {
    if (k.startsWith('NEXT_PUBLIC_')) {
      safe[k] = v;
    } else {
      stripped += 1;
    }
  }
  return { safe, stripped };
}

let totalStripped = 0;
const lines = [];
for (const mode of ['production', 'development', 'test']) {
  const { safe, stripped } = keepOnlyPublicVars(mod[mode]);
  totalStripped += stripped;
  lines.push(`export const ${mode} = ${JSON.stringify(safe)};`);
}

fs.writeFileSync(nextEnvPath, lines.join('\n') + '\n', 'utf8');

// Final verification: ensure zero known server-only secret key names remain in next-env.mjs
const written = fs.readFileSync(nextEnvPath, 'utf8');
for (const forbidden of [
  'SUPABASE_SERVICE_ROLE_KEY',
  'CNIC_ENCRYPTION_KEY',
  'APP_HMAC_SECRET',
  'SUPABASE_ACCESS_TOKEN',
  'SUPABASE_DB_PASSWORD',
]) {
  if (written.includes(forbidden)) {
    console.error(`sanitize-open-next-env: FAILED — ${forbidden} still present.`);
    process.exit(1);
  }
}

console.log(
  `sanitize-open-next-env: Stripped ${totalStripped} server-only env entries from .open-next/cloudflare/next-env.mjs (build output contains public NEXT_PUBLIC_* vars only).`
);
