# PROJECT NOTES — Dolmen Mall Lahore: Retail Desk

**Prepared by:** BranHox Private Limited  
**Target Location:** Dolmen Mall Lahore, Pakistan  
**Reporting Timezone:** `Asia/Karachi` (PKT, UTC+05:00)  
**Currency:** `PKR` (`NUMERIC(12, 2)`)  
**Linked Supabase Project:** `Dolman` (`xlvbpiapoewmfhmimqkx`, Southeast Asia — Singapore, PostgreSQL 17)

---

## 1. Pre-Deployment & Business Rule Integration Status

- **Supabase Connection:** Dedicated project `xlvbpiapoewmfhmimqkx` (`Dolman`), PostgreSQL 17, `NEXT_PUBLIC_DEMO_MODE=false`.
- **Auth Configuration:** Public user signup disabled (`disable_signup: true`), JWT access-token lifetime `jwt_exp = 3600s` (1 hour).
- **Migrations Applied (5/5):**
  1. `20261202000100_initial_schema.sql` — Tables (`staff_profiles`, `customer_registrations`, `registration_invoices`, `audit_logs`), sequence (`registration_ref_seq`), constraints, indexes, and `service_role`-only transactional RPC `public.create_customer_registration`.
  2. `20261202000200_rls_policies.sql` — `ENABLE` & `FORCE ROW LEVEL SECURITY` on all 4 tables; `REVOKE ALL` from `PUBLIC`, `anon`, and write privileges from `authenticated`; column-level `SELECT` grant on `customer_registrations` excluding `cnic_encrypted` and `cnic_hash`.
  3. `20261203000300_private_rls_helpers.sql` — Moved `is_active_admin()` and `is_active_staff()` `SECURITY DEFINER` helpers into unexposed `private` schema and dropped `public.*` copies.
  4. `20261203000400_security_hardening_rls_and_rpc.sql` — Added `private.has_active_auth_session()`, upgraded `private.is_active_staff()` / `private.is_active_admin()` for immediate session revocation on PostgREST, tightened `staff_select_own_or_admin_all`, added `trg_staff_profiles_revoke_sessions` trigger on deactivation, added `service_role`-only `public.revoke_staff_sessions(uuid)`, and hardened `public.create_customer_registration` with `FOR SHARE` row locking, explicit role (`ba`, `admin`), `auth.users` ban/deletion, and active `auth.sessions` checks.
  5. `20261203000500_allow_duplicate_coupons.sql` — Owner-approved business rule update: dropped `customer_registrations_coupon_normalized_key` `UNIQUE` constraint and created non-unique B-tree index `idx_registrations_coupon_normalized` to allow duplicate coupon numbers across registrations and BAs while preserving mandatory manual coupon entry, coupon search, `registration_ref` uniqueness, `idempotency_key` uniqueness, and `registration_invoices.invoice_normalized` uniqueness.
- **Owner-Approved Final Business Rule Updates Implemented:**
  - **Coupon Numbers:** Mandatory manual entry preserved; duplicate coupon numbers now allowed across registrations and across different BAs; **Coupons Recorded** dashboard metric counts total recorded coupon entries (not distinct coupon numbers); invoice uniqueness, `registration_ref` uniqueness, and idempotent double-submit protection preserved.
  - **Admin CSV Export:** Authorized Admin CSV downloads decrypt complete unmasked CNIC values strictly on the server after verifying the active Admin session (`requireStaffApi(['admin'])` + `verifyAuthenticatedSessionActor(['admin'])`). CNIC remains AES-256-GCM encrypted at rest in Postgres and masked by default throughout the UI and JSON APIs. Every export sets non-caching headers (`Cache-Control: no-store, no-cache, must-revalidate, private`, `Pragma: no-cache`, `Expires: 0`), applies OWASP CSV formula neutralization, displays a concise confidentiality warning modal (`CsvExportConfirmModal`) prior to download, and writes a mandatory `csv_exported` entry to `audit_logs` (with Admin identity, timestamp, filters, row count, and `includesUnmaskedCnic: true` — zero plaintext CNIC in audit logs, app logs, or browser storage).
- **Permanent Admin & Clean Pre-Deployment State:**
  - **Permanent Admin Preserved:** `AD-01` · `Campaign Admin` · `admin@branhox.com` (`admin`, `is_active = true`, password preserved untouched) + its `admin_password_set_cli` audit log (`a2582d2b-341a-47ed-ae29-e3560b462467`).
  - **Owner-Approved Manual Test Cleanup Verified:** Deleted manual test registration `REG-1069` (and cascaded invoice `INV76567`), manual test BA account `BA-01` (`afnan@branhox.com`, including its Supabase Auth user), and the exact `5` confirmed manual-test `audit_logs` entries.
  - **Current Live DB Counts:** `1` staff profile (`AD-01`), `1` `auth.users` account, `0` BA accounts, `0` customer registrations, `0` invoices, `1` audit log (`admin_password_set_cli` for `AD-01`).
- **Environment Hardening:** Temporary `SUPABASE_ACCESS_TOKEN` and `SUPABASE_DB_PASSWORD` removed from `.env.local` (file permissions `0600`, excluded via `.gitignore`). Runtime Supabase URL/API keys and existing `CNIC_ENCRYPTION_KEY` / `APP_HMAC_SECRET` preserved untouched.

---

## 2. Security & Database Architecture Decisions

| Control | Verified Implementation |
|---|---|
| Service-role RPC identity enforcement | Because `auth.uid()` is `NULL` under `service_role`, every privileged method in `src/lib/data/supabase-store.ts` invokes `verifyAuthenticatedSessionActor()` first, verifying the live session via `supabase.auth.getUser()`, asserting `user.id === actor.id`, active status, non-banned user, and allowed role, and binding `p_submitted_by` / `actor_id` strictly to the server-verified `user.id`. |
| Forged BA attribution rejection | `createRegistrationApiSchema` uses Zod `.strict()`, rejecting any extra/forged attribution keys on `POST /api/registrations` with HTTP `400` (`0` inserted rows). `GET /api/registrations` rejects forged BA cross-agent query parameters with HTTP `403`. |
| In-transaction DB staff, role & session checks | `public.create_customer_registration` locks `staff_profiles` `FOR SHARE`, enforces `p_submitted_by IS NOT NULL`, `is_active = true`, `role IN ('ba', 'admin')`, non-banned/non-deleted `auth.users`, and an active non-expired `auth.sessions` row inside the ACID transaction. Executable strictly by `service_role`. |
| Access-token expiration vs. immediate session revocation | Access-token expiration is stateless JWT `exp` (`3600s` / 1 hour). Immediate session revocation is enforced independently of `exp`: logout runs `signOut({ scope: 'global' })`, deactivation triggers `trg_staff_profiles_revoke_sessions` + `ban_duration: '876000h'`, and password resets call `public.revoke_staff_sessions`. Next.js `/api/*` rejects immediately (`401`) and direct PostgREST queries return `0` rows across all 4 tables immediately via `private.has_active_auth_session()`. |
| Inactive BA direct PostgREST isolation | `staff_select_own_or_admin_all` requires `private.is_active_staff()` / `private.is_active_admin()`. Direct PostgREST queries with an inactive BA's unexpired JWT return `0` rows across all 4 tables. |
| Column-level CNIC protection | `authenticated` `SELECT` on `public.customer_registrations` explicitly omits `cnic_encrypted` and `cnic_hash` (PostgreSQL error `42501` on direct query). |
| CNIC authenticated encryption & authorized Admin CSV | Server-side AES-256-GCM (`v1:<iv>:<tag>:<ct>`) with fresh 12-byte random IV + AAD binding + keyed HMAC-SHA256 `cnic_hash`. Plaintext CNIC is never stored in Postgres, audit logs, or browser storage; decrypted strictly on the server only for verified active Admin CNIC reveal and Admin CSV export. |
| CSV formula neutralization & non-caching | Neutralizes `=`, `+`, `-`, `@`, `\t`, `\r` cells, sets `Cache-Control: no-store, no-cache, must-revalidate, private`, `Pragma: no-cache`, `Expires: 0`, prompts Admin with confidentiality warning modal, and writes `csv_exported` (`includesUnmaskedCnic: true`, zero plaintext CNIC) to `audit_logs`. |
| Bundle & repository secret hygiene | Verified `0` secrets across `153` scanned repository + `.next/static/` browser bundle files; `.env.local`, `.next/`, `node_modules/`, `*.tsbuildinfo`, `supabase/.temp/` excluded by `.gitignore`. |

---

## 3. Verified Pre-Deployment Regression & Advisor Results

- **Migration Validator (`npm run db:validate`):** **24 / 24 PASS** across all 5 migrations.
- **Production Build (`npm run build`):** **PASS** (`Next.js 15.5.29`, `NEXT_PUBLIC_DEMO_MODE=false`, strictly without `SUPABASE_ACCESS_TOKEN` or `SUPABASE_DB_PASSWORD`).
- **TypeScript (`npm run typecheck`):** **PASS** (0 errors).
- **ESLint (`npm run lint`):** **PASS** (0 warnings, 0 errors).
- **Vitest Unit & Workflow Tests (`npm test`):** **PASS** (3 files, **13 / 13** tests, updated for duplicate coupons, recorded coupon counts, unmasked Admin CSV, and strict attribution rejection).
- **Live Supabase Regression, Concurrency & Security Audit (`node scripts/e2e-supabase-verify.mjs`, post-Migration-005 run tag `916D7F`):** **91 / 91 PASS** (strictly without migration credentials):
  - **Auth tests (8):** Public signup denied, forged demo cookie & demo creds rejected, unauthenticated routes blocked, Admin login, 3 temporary BA accounts created, BA blocked from `/admin` & admin APIs, immediate denial of existing BA session on deactivation, password reset & global logout verified.
  - **Registration & business-rule regression tests (12):**
    - Invalid CNIC/email/worth/consent rejected (`400`).
    - Multi-invoice registration persisted atomically; accidental double submission (`idempotencyKey` retry) returned `200` with `wasDuplicateIdempotency: true` (`0` duplicates).
    - **Same coupon with different invoice by same BA:** accepted (`201`).
    - **Same coupon submitted by a different BA with different invoice:** accepted (`201`).
    - **Concurrent same-coupon submissions with distinct invoices:** both accepted (`[201, 201]`).
    - **Duplicate invoice + transaction rollback:** rejected (`409`), `0` orphaned registration or invoice rows.
    - **Concurrent duplicate invoice race:** exact `[201, 409]`.
    - Repeat customer with new invoice succeeded with fresh AES-256-GCM IV, matching blind hash, and zero plaintext CNIC digits in `cnic_encrypted`.
  - **Multi-agent concurrency (12):** `BA-93` was deactivated for inactive-session testing, then explicitly reactivated (`ba93ReactivatedBeforeConcurrency: true`), password-reset, logout-tested, and freshly signed in before 3 active BAs (`BA-91`, `BA-92`, reactivated `BA-93`) submitted 4 concurrent registrations each (`12 / 12` HTTP `201`), zero lost writes, exact per-BA attribution.
  - **Admin dashboard, coupon search, unmasked CSV & CNIC reveal (9):**
    - Exact live PostgreSQL totals: `+19` registrations, **`+19` Coupons Recorded** (proving total recorded entries are counted rather than `16` distinct coupon numbers), exact BA-91 `todayCouponsCount`, exact PKR worth sum.
    - Coupon search returned all `3` registrations sharing duplicate coupon `CP-<tag>-001` across `BA-91` and `BA-92`; list API preserved masked CNIC (`•••••-•••••••-1`) with zero plaintext CNIC leakage.
    - **Authorized Admin CSV export:** HTTP `200`, `Cache-Control: no-store`, `Pragma: no-cache`, formula injection neutralized, complete unmasked CNIC (`35202-9876543-1`) exported accurately.
    - **Unauthorized CSV export:** BA (`403`), unauthenticated (`401`), and logged-out Admin replayed cookie (`401`) all denied.
    - Audited Admin CNIC reveal (`200`) + BA reveal blocked (`403`); `audit_logs` verified (`csv_exported` with `includesUnmaskedCnic: true` and **zero** plaintext CNIC digits anywhere in `audit_logs`).
  - **Direct PostgREST RLS & bundle security audit (12):** `anon` denied on all 4 tables, BA row isolation verified, `cnic_encrypted` & `cnic_hash` column `SELECT` denied, direct `INSERT`/RPC/`UPDATE` denied, BA `audit_logs` returns `0` rows, `.next/static/` bundle secret scan clean.
  - **Phase 3 targeted security checks (38):** Inactive BA direct PostgREST (`0` rows across all 4 tables with `3599s` left before `exp`), DB-level RPC guards (`STAFF_IDENTITY_REQUIRED`, `STAFF_INACTIVE_OR_NOT_FOUND`, `STAFF_SESSION_INACTIVE`), password-reset immediate revocation, BA & Admin post-logout immediate revocation (`3599s` / `3542s` left before `exp`, `401` on APIs and `0` rows on PostgREST), forged BA attribution rejection (8 body keys `400`, 3 query params `403`).
- **Supabase Advisors (post-Migration 005):**
  - **Database / Schema / RLS / Function Security Advisors:** **0** findings.
  - **Supabase Auth Security Advisor:** **1 `WARN`** (`auth_leaked_password_protection` — HaveIBeenPwned check requires Supabase Pro Plan; HTTP `402` on Free plan).
  - **Performance Advisors:** **4** `INFO`-level `unused_index` notices (0 warnings/errors).

---

## 4. Encryption Key Backup & Operational Security Requirements

> **CRITICAL:** Never store `CNIC_ENCRYPTION_KEY` or `APP_HMAC_SECRET` in Git, documentation, chat transcripts, screenshots, or client-side (`NEXT_PUBLIC_*`) environment variables.

1. **`CNIC_ENCRYPTION_KEY` (32-byte AES-256-GCM key):** Losing this key makes all historical `cnic_encrypted` values permanently unrecoverable. Maintain encrypted backups in at least two restricted, access-controlled vaults.
2. **`APP_HMAC_SECRET` (32-byte HMAC-SHA256 key):** Losing or changing this key breaks consistent `cnic_hash` blind-index correlation across historical and new registrations. Store alongside `CNIC_ENCRYPTION_KEY` in the same restricted secret vault.
3. **Production Deployment Injection:** Inject these exact preserved keys via the hosting provider's encrypted Server-Only Secrets manager.
4. **Revoke Temporary Supabase PAT:** Revoke the temporary Supabase Personal Access Token used for Migration 005 in **Supabase Dashboard -> Account Settings -> Access Tokens**.

---

## 5. Finalized vs. Remaining Pre-Launch Business Decisions

**Owner-Finalized Rules:**
- Duplicate coupon numbers are permitted across registrations and across BAs (manual entry remains mandatory; dashboard counts recorded coupon entries).
- Invoice numbers remain globally unique (`registration_invoices.invoice_normalized`).
- Authorized Admin CSV exports contain full server-decrypted CNIC numbers with confidentiality warning, non-caching headers, formula neutralization, and mandatory audit logging; UI remains masked by default.

**Remaining Optional Sign-Off Items (if applicable before launch):**
1. Confirm retention & purging schedule for encrypted CNIC data (format check is 13-digit Pakistani CNIC format only, not NADRA verification).
2. Confirm whether daily/campaign per-customer submission caps are needed for repeat customers.
3. Confirm supervisor/admin void or correction policy for immutable BA submissions.
4. Confirm final client brand name, logo, and theme tokens (configurable via `NEXT_PUBLIC_*` env vars).
5. Consider upgrading Supabase to Pro Plan for HaveIBeenPwned leaked password protection and custom SMTP before public launch.
