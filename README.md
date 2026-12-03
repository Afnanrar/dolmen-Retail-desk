# Dolmen Mall Lahore – Retail Desk

Customer Registration and Coupon Management web application (PWA) developed by **BranHox Private Limited** for retail campaign operations at **Dolmen Mall Lahore, Pakistan**.

The application faithfully implements the client-approved UI/UX design preserved in:
- `BranHox_Retail_App_UIUX_Proposal.pdf`
- `BranHox_Retail_UI_Prototype.html`

---

## Integration & Deployment Readiness Status

- **Phase 1 (Approved UI + Isolated Local Demo Mode):** Complete & owner-approved.
- **Phase 2 (Real Supabase PostgreSQL + Supabase Auth):** Complete against dedicated Supabase project **`Dolman` (`xlvbpiapoewmfhmimqkx`)**, PostgreSQL 17, `NEXT_PUBLIC_DEMO_MODE=false`.
- **Phase 3 (Security Hardening, Immediate Session Revocation & Permanent Admin Setup):** Complete & verified.
- **Final Business Rule Updates & Pre-Deployment Verification:** Complete & verified (`Migration 005` applied, duplicate coupons enabled, authorized unmasked Admin CSV export with confidentiality warning modal, clean pre-deployment DB preserving permanent Admin `AD-01`).
- **Phase 5 (Cloudflare Workers Deployment Preparation):** Complete & verified locally inside the real Cloudflare Workers runtime (`@opennextjs/cloudflare@1.20.19` + `wrangler@4.170.0` `workerd` preview) with **91/91** live Supabase regression & security checks passing, **0** secrets in `.open-next/` build output, and `6117.20 KiB` uncompressed / `1223.26 KiB` gzipped Worker bundle size.

---

## Technology Stack

- **Framework:** Next.js 15.5 (`15.5.29`, App Router) + React 19
- **Cloudflare Runtime Adapter:** `@opennextjs/cloudflare` (`1.20.19`) + Wrangler (`4.170.0`), `nodejs_compat`, `global_fetch_strictly_public`, non-caching (`dummy` incremental/tag cache)
- **Language:** TypeScript (strict mode + `noUncheckedIndexedAccess`)
- **Styling:** Tailwind CSS v4 + design tokens matching the approved prototype
- **Icons:** Lucide React
- **Forms & Validation:** React Hook Form + strict Zod schemas (`.strict()` mass-assignment & attribution-spoofing protection)
- **Database & Auth:** Supabase PostgreSQL 17, Supabase Auth (`@supabase/ssr`), forced Row Level Security (`FORCE ROW LEVEL SECURITY`), column-level `SELECT` privileges, session-bound `private`-schema RLS helpers (`private.has_active_auth_session()`), automatic deactivation session-revocation trigger, and `service_role`-restricted atomic PostgreSQL RPC
- **Security:** AES-256-GCM field-level CNIC encryption (`node:crypto` via `nodejs_compat`), HMAC-SHA256 blind indexing, `HttpOnly` cookie sessions, immediate session revocation independent of JWT `exp`, server-only Admin CSV decryption with confidentiality warning & `no-store` / `CDN-Cache-Control: no-store` headers, CSV formula-injection neutralization, append-only audit logs
- **PWA:** Web App Manifest (`public/manifest.webmanifest`), static-only Service Worker (`public/sw.js`), standalone icons, offline banner
- **Testing:** Vitest unit/workflow tests + 91-check live Supabase regression, concurrency & security audit suite (tested on both Node.js and Cloudflare `workerd`) + SQL migration validator

---

## Running Locally

### Standard Next.js Local Server (Real Supabase Mode)
`.env.local` contains **only** runtime credentials (`NEXT_PUBLIC_DEMO_MODE=false`, Supabase URL/Anon/Service-Role keys, branding variables, `CNIC_ENCRYPTION_KEY`, and `APP_HMAC_SECRET`).

```bash
npm install
npm run db:validate
npm run typecheck
npm run lint
npm test
npm run build
npm run start
# Open http://localhost:3000/login
```

### Cloudflare Workers Local Preview (`workerd`)
Wrangler reads local runtime secrets from `.dev.vars` (gitignored). Build output is automatically sanitized by `scripts/sanitize-open-next-env.mjs` so server-only secrets are never bundled into `.open-next/`.

```bash
# 1. Copy runtime env to gitignored .dev.vars for local workerd preview
cp .env.local .dev.vars && chmod 600 .dev.vars

# 2. Build and preview inside real Cloudflare Workers (workerd)
npm run cf:build
npm run cf:preview:serve
# Open http://localhost:8787/login

# 3. Remove .dev.vars when finished if you prefer keeping secrets only in .env.local
rm -f .dev.vars
```

---

## Deploying to Cloudflare Workers

### Build & Deployment Settings (Cloudflare Workers Builds / Git Integration)
- **Git Repository:** `https://github.com/Afnanrar/dolmen-Retail-desk.git` (`main`)
- **Cloudflare Worker Name:** `dolmen-retail-desk`
- **Build Command:** `npm run cf:build`
- **Deploy Command:** `npx opennextjs-cloudflare deploy` *(or `npx wrangler deploy`)*
- **Root Directory:** `/`
- **Node.js Version:** `22` (`NODE_VERSION=22`)
- **Wrangler Config:** `wrangler.jsonc` (`compatibility_date: 2026-11-29`, `compatibility_flags: ["nodejs_compat", "global_fetch_strictly_public"]`, `keep_vars: true` so subsequent Wrangler deployments preserve dashboard-configured runtime variables and encrypted secrets)

### Required Build-Time Public Variables (Non-Secret)
Set in Cloudflare Workers Builds -> **Build Variables** (and mirror non-secret runtime values in Worker **Variables**):
- `NEXT_PUBLIC_DEMO_MODE` = `false`
- `NEXT_PUBLIC_BRAND_NAME` = `Retail Desk`
- `NEXT_PUBLIC_LOCATION_NAME` = `Dolmen Mall Lahore`
- `NEXT_PUBLIC_CAMPAIGN_LABEL` = `Retail campaign`
- `NEXT_PUBLIC_VENDOR_NAME` = `BranHox Private Limited`
- `NEXT_PUBLIC_APP_URL` = `https://<your-production-domain>`
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

### Required Server-Only Encrypted Runtime Secrets
Set strictly as **Cloudflare Workers Secrets** (via Cloudflare Dashboard -> Worker -> Settings -> Variables and Secrets -> Encrypt, or `npx wrangler secret put <NAME>`). **Never** place these in `wrangler.jsonc`, build variables, or Git:
- `SUPABASE_SERVICE_ROLE_KEY`
- `CNIC_ENCRYPTION_KEY` *(use exact preserved 64-hex-char key — do not regenerate)*
- `APP_HMAC_SECRET` *(use exact preserved 64-hex-char key — do not regenerate)*

### Cloudflare Free vs. Paid Plan Guidance
- **Bundle Size:** `6.12 MiB` uncompressed (`1.22 MiB` gzipped) — well under Cloudflare's `64 MiB` limit on both Free and Paid plans.
- **CPU Time Limit:** Free Plan enforces **`10 ms` CPU time per invocation**; Paid Plan (`$5/month`) provides up to **`5 minutes` (default `30s`)**. Because Next.js App Router SSR cold starts and multi-record AES-256-GCM CSV exports can exceed `10 ms` CPU, the **Workers Paid Plan (`$5/month`) is recommended for live campaign production**.

---

## Permanent Admin Password Management (Local Hidden-Input CLI)

To set or rotate the permanent Admin password locally without exposing it in shell history, chat, or logs:

```bash
npm run admin:set-password
```

---

## Encryption Key Backup & Environment Security

- **Never commit `.env.local` or `.dev.vars`** or expose `SUPABASE_SERVICE_ROLE_KEY`, `CNIC_ENCRYPTION_KEY`, or `APP_HMAC_SECRET` in `wrangler.jsonc`, build output, logs, or `NEXT_PUBLIC_*` variables.
- **Back up `CNIC_ENCRYPTION_KEY` and `APP_HMAC_SECRET` securely** in an access-controlled enterprise secrets manager / encrypted offline vault:
  - Loss of `CNIC_ENCRYPTION_KEY` makes historical encrypted customer CNICs permanently unrecoverable.
  - Loss or uncoordinated rotation of `APP_HMAC_SECRET` breaks blind-index correlation (`cnic_hash`) across historical and new records.
- **Revoke temporary Supabase PAT:** Revoke any temporary Supabase Personal Access Token used for CLI migrations in **Supabase Dashboard -> Account Settings -> Access Tokens**.

---

## Project Structure

```text
├── BranHox_Retail_App_UIUX_Proposal.pdf   # Approved UI/UX reference (preserved)
├── BranHox_Retail_UI_Prototype.html       # Approved HTML/CSS prototype (preserved)
├── open-next.config.ts                    # OpenNext Cloudflare adapter config (no-cache)
├── wrangler.jsonc                         # Cloudflare Workers config (no secrets)
├── public/
│   ├── icons/                             # PWA icons (192, 512, maskable, apple-touch)
│   ├── manifest.webmanifest               # Installable PWA manifest
│   ├── offline.html                       # Offline fallback page (no PII cached)
│   └── sw.js                              # Static-only service worker
├── scripts/
│   ├── e2e-live-check.mjs                 # Demo-mode HTTP & SSR check
│   ├── e2e-supabase-verify.mjs            # 91-check live Supabase regression & security audit (Node or workerd)
│   ├── sanitize-open-next-env.mjs         # Post-build sanitizer stripping non-public vars from .open-next
│   ├── set-admin-password.mjs             # Local TTY hidden-input permanent Admin password CLI
│   └── validate-migrations.mjs            # Static SQL schema, RLS & migration validator
├── supabase/
│   ├── config.toml                        # Supabase config (Postgres 17, signup disabled)
│   ├── seed.sql                           # Initial Admin provisioning reference
│   └── migrations/
│       ├── 20261202000100_initial_schema.sql
│       ├── 20261202000200_rls_policies.sql
│       ├── 20261203000300_private_rls_helpers.sql
│       ├── 20261203000400_security_hardening_rls_and_rpc.sql
│       └── 20261203000500_allow_duplicate_coupons.sql
├── src/
│   ├── app/                               # Next.js App Router pages & API routes
│   ├── components/                        # Reusable UI, BA, Admin (incl. CSV confidentiality modal), Auth & PWA components
│   ├── config/brand.ts                    # Configurable brand & runtime mode settings
│   ├── lib/
│   │   ├── auth/session.ts                # Server-side Supabase Auth + active staff guard
│   │   ├── data/                          # Repository facade, hardened Supabase store, Demo store
│   │   ├── security/                      # AES-256-GCM crypto + OWASP CSV formula protection
│   │   ├── supabase/                      # Browser, Server SSR, and Server-Only Admin clients
│   │   ├── validation/registration.ts     # Shared strict Zod schemas, CNIC & invoice normalizers
│   │   ├── format.ts                      # PKR formatting & Asia/Karachi date/time helpers
│   │   └── http.ts                        # No-store + CDN-Cache-Control helpers & safe error mapping
│   ├── middleware.ts                      # Edge session refresh & route protection
│   └── types/domain.ts                    # Shared domain TypeScript interfaces
└── tests/
    ├── validation.test.ts
    ├── security.test.ts
    └── workflows.test.ts
```

---

## Available Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start Next.js development server on `http://localhost:3000` |
| `npm run build` | Build standard Next.js production bundle |
| `npm run start` | Run standard Next.js production server on `http://localhost:3000` |
| `npm run cf:build` | Build OpenNext Cloudflare Worker bundle and sanitize build env output |
| `npm run cf:preview` | Build and preview locally inside Cloudflare Workers (`workerd`) |
| `npm run cf:preview:serve` | Preview already-built Worker inside Cloudflare `workerd` |
| `npm run cf:dry-run` | Run `wrangler deploy --dry-run` to validate packaging and upload size |
| `npm run cf:deploy` | Build sanitized Worker bundle and deploy to Cloudflare Workers |
| `npm run cf:typegen` | Generate `cloudflare-env.d.ts` bindings via Wrangler |
| `npm run typecheck` | Run strict TypeScript check (`tsc --noEmit`) |
| `npm run lint` | Run Next.js ESLint checks |
| `npm test` | Run Vitest unit and workflow tests |
| `npm run db:validate` | Validate all 5 Supabase SQL migrations & RLS definitions |
| `npm run admin:set-password` | Set or rotate the permanent Admin password locally with hidden terminal input |
| `E2E_BASE_URL=http://127.0.0.1:8787 node scripts/e2e-supabase-verify.mjs` | Run full 91-check live Supabase regression & security audit against local Workers preview |
