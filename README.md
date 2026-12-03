# Dolmen Mall Lahore – Retail Desk

Customer Registration and Coupon Management web application (PWA) developed by **BranHox Private Limited** for retail campaign operations at **Dolmen Mall Lahore, Pakistan**.

The application faithfully implements the client-approved UI/UX design preserved in:
- `BranHox_Retail_App_UIUX_Proposal.pdf`
- `BranHox_Retail_UI_Prototype.html`

---

## Integration & Pre-Deployment Status

- **Phase 1 (Approved UI + Isolated Local Demo Mode):** Complete & owner-approved.
- **Phase 2 (Real Supabase PostgreSQL + Supabase Auth Integration):** Complete against dedicated Supabase project **`Dolman` (`xlvbpiapoewmfhmimqkx`)** in Southeast Asia (Singapore), PostgreSQL 17, with `NEXT_PUBLIC_DEMO_MODE=false`.
- **Phase 3 (Security Hardening, Immediate Session Revocation & Permanent Admin Setup):** Complete & verified.
- **Final Business Rule Updates & Pre-Deployment Verification:** Complete & verified (**91/91** live Supabase regression, concurrency, and security checks passing strictly without migration credentials):
  - **Duplicate Coupons Allowed:** Manual coupon entry remains mandatory; duplicate coupon numbers are permitted across registrations and different BAs (`Migration 005`); **Coupons Recorded** counts total recorded entries; invoice numbers remain globally unique.
  - **Authorized Admin CSV Export:** Exports complete server-decrypted CNIC numbers strictly for verified active Admins after a concise confidentiality warning modal, with `Cache-Control: no-store`, `Pragma: no-cache`, OWASP formula neutralization, and mandatory `csv_exported` audit logging (zero plaintext CNIC in audit logs, UI, or browser storage). CNIC stays encrypted in Postgres and masked by default throughout the UI.
- **Database / RLS Security Advisors:** **0** findings. *(1 Supabase Auth `WARN`: `auth_leaked_password_protection` requires Supabase Pro Plan.)*
- **Public Auth Signup:** Disabled (`disable_signup: true`).
- **Permanent Admin Account:** Provisioned & active (`AD-01` · `Campaign Admin` · `admin@branhox.com`). Clean pre-deployment DB (`0` test BAs, `0` test registrations, `0` test invoices).

---

## Technology Stack

- **Framework:** Next.js 15.5 (App Router) + React 19
- **Language:** TypeScript (strict mode + `noUncheckedIndexedAccess`)
- **Styling:** Tailwind CSS v4 + design tokens matching the approved prototype
- **Icons:** Lucide React
- **Forms & Validation:** React Hook Form + strict Zod schemas (`.strict()` mass-assignment & attribution-spoofing protection)
- **Database & Auth:** Supabase PostgreSQL 17, Supabase Auth (`@supabase/ssr`), forced Row Level Security (`FORCE ROW LEVEL SECURITY`), column-level `SELECT` privileges, session-bound `private`-schema RLS helpers (`private.has_active_auth_session()`), automatic deactivation session-revocation trigger, and `service_role`-restricted atomic PostgreSQL RPC
- **Security:** AES-256-GCM field-level CNIC encryption, HMAC-SHA256 blind indexing, `HttpOnly` cookie sessions, immediate session revocation independent of JWT `exp`, server-only Admin CSV decryption with confidentiality notice & non-caching headers, CSV formula-injection neutralization, append-only audit logs
- **PWA:** Web App Manifest (`public/manifest.webmanifest`), static-only Service Worker (`public/sw.js`), standalone icons, offline banner
- **Testing:** Vitest unit/workflow tests + 91-check live Supabase regression, concurrency & security audit suite + SQL migration validator

---

## Permanent Admin Password Management (Local Hidden-Input CLI)

To set or rotate the permanent Admin password locally without exposing it in shell history, chat, or logs:

```bash
npm run admin:set-password
```

This prompts with terminal echo disabled (minimum 12 characters, at least 3 character classes), updates Supabase Auth using `.env.local` runtime credentials, and immediately revokes prior sessions.

---

## Running Locally (Real Supabase Mode — Current Default)

`.env.local` contains **only** runtime credentials (`NEXT_PUBLIC_DEMO_MODE=false`, Supabase URL/Anon/Service-Role keys, branding variables, `CNIC_ENCRYPTION_KEY`, and `APP_HMAC_SECRET`). Temporary migration credentials (`SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`) have been removed.

```bash
# 1. Install dependencies
npm install

# 2. Verify migrations, types, lint, unit tests, and production build
npm run db:validate
npm run typecheck
npm run lint
npm test
npm run build

# 3. Start the local production server
npm run start
# Open http://localhost:3000/login
```

### Optional Isolated Demo Mode

To preview synthetic demo data locally without signing into Supabase, set `NEXT_PUBLIC_DEMO_MODE=true` in `.env.local` and rebuild (`npm run build && npm run start`). When `NEXT_PUBLIC_DEMO_MODE=false`, all demo credentials, demo cookies, and preview shortcuts are completely disabled.

---

## Encryption Key Backup & Environment Security

- **Never commit `.env.local`** or expose `SUPABASE_SERVICE_ROLE_KEY`, `CNIC_ENCRYPTION_KEY`, or `APP_HMAC_SECRET` in source code, logs, documentation, or `NEXT_PUBLIC_*` variables.
- **Back up `CNIC_ENCRYPTION_KEY` and `APP_HMAC_SECRET` securely** in an access-controlled enterprise secrets manager / encrypted offline vault:
  - Loss of `CNIC_ENCRYPTION_KEY` makes historical encrypted customer CNICs permanently unrecoverable.
  - Loss or uncoordinated rotation of `APP_HMAC_SECRET` breaks blind-index correlation (`cnic_hash`) across historical and new records.
- **Revoke temporary Supabase PAT:** Revoke any temporary Supabase Personal Access Token used for CLI migrations in **Supabase Dashboard -> Account Settings -> Access Tokens**.

---

## Configurable Branding

Branding tokens can be customized per client deployment via environment variables (see `src/config/brand.ts` and `.env.example`):

- `NEXT_PUBLIC_BRAND_NAME` (default: `Retail Desk`)
- `NEXT_PUBLIC_LOCATION_NAME` (default: `Dolmen Mall Lahore`)
- `NEXT_PUBLIC_CAMPAIGN_LABEL` (default: `Retail campaign`)
- `NEXT_PUBLIC_VENDOR_NAME` (default: `BranHox Private Limited`)

---

## Project Structure

```text
├── BranHox_Retail_App_UIUX_Proposal.pdf   # Approved UI/UX reference (preserved)
├── BranHox_Retail_UI_Prototype.html       # Approved HTML/CSS prototype (preserved)
├── public/
│   ├── icons/                             # PWA icons (192, 512, maskable, apple-touch)
│   ├── manifest.webmanifest               # Installable PWA manifest
│   ├── offline.html                       # Offline fallback page (no PII cached)
│   └── sw.js                              # Static-only service worker
├── scripts/
│   ├── e2e-live-check.mjs                 # Demo-mode HTTP & SSR check
│   ├── e2e-supabase-verify.mjs            # 91-check live Supabase regression, concurrency & security audit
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
│   │   └── http.ts                        # No-store JSON helpers & safe error mapping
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
| `npm run build` | Build optimized production bundle |
| `npm run start` | Run production server on `http://localhost:3000` |
| `npm run typecheck` | Run strict TypeScript check (`tsc --noEmit`) |
| `npm run lint` | Run Next.js ESLint checks |
| `npm test` | Run Vitest unit and workflow tests |
| `npm run db:validate` | Validate Supabase SQL migrations & RLS/session hardening definitions |
| `npm run admin:set-password` | Set or rotate the permanent Admin password locally with hidden terminal input |
| `node scripts/e2e-supabase-verify.mjs` | Run full 91-check live Supabase regression, concurrency & security audit (requires `NEXT_PUBLIC_DEMO_MODE=false` + live server) |
