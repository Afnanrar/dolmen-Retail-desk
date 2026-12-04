# PROJECT NOTES — Dolmen Mall Lahore: Retail Desk

**Prepared by:** BranHox Private Limited  
**Target Location:** Dolmen Mall Lahore, Pakistan  
**Reporting Timezone:** `Asia/Karachi` (PKT, UTC+05:00)  
**Currency:** `PKR` (`NUMERIC(12, 2)`)  
**Linked Supabase Project:** `Dolman` (`xlvbpiapoewmfhmimqkx`, Southeast Asia — Singapore, PostgreSQL 17)  
**GitHub Repository:** `https://github.com/Afnanrar/dolmen-Retail-desk.git` (`main`)

---

## 1. Phase 5 — Cloudflare Workers Deployment Preparation Status

- **Selected Adapter:** **`@opennextjs/cloudflare@1.20.19`** + **`wrangler@4.170.0`** (chosen over `vinext@1.4.7` after empirical comparison).
  - **Justification:** `@opennextjs/cloudflare@1.20.19` natively supports our exact installed `next@15.5.29` (`peerDependencies: ">=15.5.29 <16"`) and keeps the verified Next.js 15 compiler, `middleware.ts`, `next/headers`, `@supabase/ssr`, and Tailwind v4 PostCSS pipeline intact with minimal architectural change. By contrast, `vinext@1.4.7` requires switching `"type": "module"`, replacing `next build` with Vite 8 + `@vitejs/plugin-rsc` + `react-server-dom-webpack`, creating `vite.config.ts`, and adopting a reimplemented Next.js API surface (`npx vinext check` scored `93%`, flagging CommonJS globals and partial `reactStrictMode`).
- **Cloudflare Configuration Added:**
  - `open-next.config.ts` — `defineCloudflareConfig` with `incrementalCache: 'dummy'`, `tagCache: 'dummy'`, `queue: 'dummy'`, `enableCacheInterception: false`, and `routePreloadingBehavior: 'none'` (strictly zero server-side caching of authenticated pages/records, zero R2 dependency, minimal cold-start CPU).
  - `wrangler.jsonc` — Worker name `dolmen-retail-desk`, `main: ".open-next/worker.js"`, `compatibility_date: "2026-11-29"`, `compatibility_flags: ["nodejs_compat", "global_fetch_strictly_public"]`, `keep_vars: true` (preserves dashboard-configured plaintext runtime variables across subsequent Wrangler deployments; encrypted Workers Secrets are always preserved), `assets` binding (`ASSETS`), `WORKER_SELF_REFERENCE` self-binding (`dolmen-retail-desk`), `observability.enabled: true`, and ONLY non-secret public defaults in `vars` (zero secrets).
  - `scripts/sanitize-open-next-env.mjs` — Post-build sanitizer automatically executed by `npm run cf:build` that strips all non-`NEXT_PUBLIC_*` variables from `.open-next/cloudflare/next-env.mjs`, guaranteeing that server-only secrets (`SUPABASE_SERVICE_ROLE_KEY`, `CNIC_ENCRYPTION_KEY`, `APP_HMAC_SECRET`) are **never** baked into build output even during local builds where `.env.local` is present.
  - `next.config.ts`, `src/lib/http.ts`, `src/app/api/admin/export/route.ts` — Added `initOpenNextCloudflareForDev()` (dev-only) and explicit `CDN-Cache-Control: no-store` + `Cache-Control: no-store, no-cache, must-revalidate, private` + `Pragma: no-cache` on `/`, `/(ba|admin|login)(.*)`, `/api/(.*)`, and `/api/admin/export`.
  - `.gitignore` & `tsconfig.json` — Excluded `.open-next/`, `.wrangler/`, `.dev.vars`, and `.dev.vars.*`.
- **Cloudflare Workers Plan Limits Analysis (Free vs. Paid):**
  - **Bundle Size:** Measured via `wrangler deploy --dry-run`: **`6117.20 KiB` (~5.97 MiB) uncompressed / `1223.26 KiB` (~1.19 MiB) gzipped** + 91 static assets in `.open-next/assets`. Fits comfortably within Cloudflare's **64 MiB uncompressed limit** (both Free and Paid plans) and even under the legacy 3 MiB gzipped ceiling.
  - **Memory:** `128 MB` per isolate (both Free and Paid plans) — ample for Retail Desk workloads.
  - **Requests:** `100,000 requests/day` on Free Plan vs. `10M/month` included on Paid Plan (`$5/month`) — Dolmen Mall campaign desk traffic is well below 100k/day.
  - **CPU Time (Critical Differentiator):** **Free Plan = `10 ms` CPU time per invocation** vs. **Paid Plan (`$5/month`) = up to `5 minutes` (default `30s`) CPU time per invocation**. While network I/O wait time to Supabase does not count toward Workers CPU time, Next.js 15 App Router SSR + React 19 RSC rendering + AES-256-GCM CSV decryption for larger exports can exceed `10 ms` CPU on cold starts or large CSV downloads. **Recommendation:** Free Plan works for initial smoke testing/low-load validation, whereas **Workers Paid Plan (`$5/month`) is strongly recommended for live campaign production** to prevent `Error 1102` (CPU time limit exceeded) during SSR cold starts or large Admin CSV exports.

---

## 2. Database, Business Rules & Security Architecture

- **Migrations Applied (5/5 on `Dolman` / `xlvbpiapoewmfhmimqkx`):**
  1. `20261202000100_initial_schema.sql`
  2. `20261202000200_rls_policies.sql`
  3. `20261203000300_private_rls_helpers.sql`
  4. `20261203000400_security_hardening_rls_and_rpc.sql`
  5. `20261203000500_allow_duplicate_coupons.sql`
- **Owner-Approved Final Business Rules:**
  - Manual coupon entry mandatory; duplicate coupon numbers allowed across registrations and different BAs; **Coupons Recorded** counts total recorded coupon entries; invoice numbers remain globally unique (`registration_invoices.invoice_normalized`); `registration_ref` and `idempotency_key` remain unique.
  - Authorized Admin CSV downloads decrypt complete unmasked CNICs strictly server-side after active Admin session verification, display a concise confidentiality warning modal (`CsvExportConfirmModal`), enforce `Cache-Control: no-store` + `CDN-Cache-Control: no-store` + `Pragma: no-cache`, neutralize CSV formulas, and write a mandatory `csv_exported` audit log (zero plaintext CNIC in audit logs, app logs, or browser storage). UI stays masked by default and Admin CNIC reveal remains preserved.
- **Security Controls Verified in Cloudflare Workers (`workerd`):**
  - `node:crypto` AES-256-GCM (`v1:<iv>:<tag>:<ct>`, fresh random 12-byte IV, AAD) and HMAC-SHA256 blind indexing run natively via `nodejs_compat`.
  - Server-side `verifyAuthenticatedSessionActor()` via `supabase.auth.getUser()` before every `service_role` operation.
  - Zod `.strict()` rejects forged BA attribution payloads (`400`) and cross-agent BA query params (`403`).
  - Immediate session revocation via `private.has_active_auth_session()`, deactivation trigger, password-reset RPC, and global logout (independent of `jwt_exp = 3600s`).
  - Post-build sanitizer ensures zero server secrets appear in `.open-next/` build output or browser assets.

---

## 3. Verified Phase 5 Test, Build & Security Audit Results

- **OpenNext Cloudflare Build (`npm run cf:build`):** **PASS** (`Next.js 15.5.29`, `@opennextjs/cloudflare@1.20.19`, `workerd` compat `2026-11-29`). Empirically verified passing in a clean environment containing **ONLY** the 8 `NEXT_PUBLIC_*` public build variables (no `.env.local`, zero server-only secrets).
- **Wrangler Packaging Dry Run (`npm run cf:dry-run`):** **PASS** (`Total Upload: 6116.04 KiB / gzip: 1223.56 KiB`, 91 static assets, `keep_vars: true`, 0 secrets bound in config).
- **TypeScript (`npm run typecheck`):** **PASS** (0 errors).
- **ESLint (`npm run lint`):** **PASS** (0 warnings, 0 errors).
- **Vitest Unit & Workflow Tests (`npm test`):** **PASS** (3 files, **13 / 13** tests).
- **Migration Validator (`npm run db:validate`):** **24 / 24 PASS** (5 migrations).
- **Live Supabase Full Regression & Security Suite on Cloudflare Workers Preview (`workerd` @ `http://localhost:8787`, run tag `31ACED`):** **91 / 91 PASS**:
  - Real Admin & BA auth, deactivation, password reset, global logout (8/8)
  - Customer registration, atomic rollback, idempotency, duplicate coupons (same BA, different BA, concurrent `[201, 201]`), duplicate invoice rejection & race (`[201, 409]`), AES-256-GCM + HMAC-SHA256 in `workerd` (12/12)
  - Multi-agent concurrency: 3 BAs × 4 concurrent submissions (12/12, with `BA-93` explicitly reactivated beforehand)
  - Admin & BA dashboard calculations (`Coupons Recorded` counts total entries), coupon search, full unmasked CNIC Admin CSV export, unauthorized CSV denial (`401`/`403`), audited CNIC reveal, zero plaintext CNIC in `audit_logs` (9/9)
  - Direct PostgREST RLS isolation, column-level CNIC protection, zero secrets in `.next/static` & `.open-next/assets` (12/12)
  - Phase 3 targeted security checks: inactive BA PostgREST (`0` rows), BA & Admin immediate logout revocation (`3597s` / `3486s` left before `exp`), forged BA attribution rejection, DB-level RPC guards (38/38)
  - Targeted cleanup verified (`0` remaining synthetic registrations, staff, or audit logs).
- **Workers Headers, Mobile & PWA Verification (`http://localhost:8787`):** `/login` (`200`, `no-store`, `CDN-Cache-Control: no-store`, `X-Frame-Options: DENY`, `width=device-width`), `/admin` & `/ba` unauthenticated (`307 -> /login`), `/api/registrations` unauthenticated (`401`, `no-store`, `CDN-Cache-Control: no-store`), `/manifest.webmanifest` (`200`, `standalone`), `/sw.js` (`200`, JS), `/offline.html` (`200`), `/icons/icon-192.png` (`200`).
- **Comprehensive Secrets Audit:** **0 secret hits** across **320 scanned files** (entire repo + `.next/static/` + entire `.open-next/` including `worker.js`, `next-env.mjs`, and `assets/`); temporary `.dev.vars` removed; permanent Admin `AD-01` (`admin@branhox.com`) and its `admin_password_set_cli` audit log preserved (`1` staff, `0` BAs, `0` registrations, `0` invoices, `1` audit log).
- **Dependency Security Audit (`npm audit` & `npm audit --omit=dev`):**
  - Resolved **9 of 10** production advisories via safe non-breaking `package.json` `overrides` (`postcss >=8.5.34`, `terser >=5.51.4`, `ws >=8.23.1`), AND resolved all **3** dev/CI advisories (`2` critical `tinypool` + `1` moderate `@vitest/mocker`/`vitest`) by upgrading dev-only test runner `vitest` to `5.1.2`.
  - **1 remaining advisory (both full & `--omit=dev`):** `zod <4.6.6` (`GHSA-mrhx-c7xc-m3w5`, high — memory exhaustion on oversized constrained collections). **Zero runtime exposure:** none of our schemas in `src/lib/validation/registration.ts` validate collections (`z.array`, `z.set`, `z.map`, `z.record`); every schema validates strictly bounded flat scalars (`.strict()`). Fixing requires a breaking major upgrade (`zod@4.6.7`, incompatible with Zod v3 APIs and `@hookform/resolvers` v3), intentionally deferred to avoid breaking changes.

---

## 4. Cloudflare Deployment Variables & Secrets (Names Only)

### Build-Time Public Variables (Cloudflare Workers Builds -> Build Variables)
- `NEXT_PUBLIC_DEMO_MODE` (`false`)
- `NEXT_PUBLIC_BRAND_NAME` (`Retail Desk`)
- `NEXT_PUBLIC_LOCATION_NAME` (`Dolmen Mall Lahore`)
- `NEXT_PUBLIC_CAMPAIGN_LABEL` (`Retail campaign`)
- `NEXT_PUBLIC_VENDOR_NAME` (`BranHox Private Limited`)
- `NEXT_PUBLIC_APP_URL` (production HTTPS URL, e.g. `https://<your-worker-or-custom-domain>`)
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

### Server-Only Encrypted Runtime Secrets (Cloudflare Worker -> Settings -> Variables & Secrets / `wrangler secret put`)
- `SUPABASE_SERVICE_ROLE_KEY`
- `CNIC_ENCRYPTION_KEY` *(preserve exact existing 64-hex-char key — NEVER regenerate!)*
- `APP_HMAC_SECRET` *(preserve exact existing 64-hex-char key — NEVER regenerate!)*

*(Also configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `NEXT_PUBLIC_APP_URL` as non-secret Runtime Plaintext Variables in Cloudflare Worker Settings so server runtime code and middleware read them identically at runtime.)*

---

## 5. Encryption Key Backup & Pre-Launch Reminders

1. Maintain encrypted offline/vault backups of `CNIC_ENCRYPTION_KEY` and `APP_HMAC_SECRET` (never regenerate or commit).
2. Confirm temporary Supabase PAT from earlier migrations has been revoked in Supabase Account Settings -> Access Tokens.
3. Update Supabase Auth **Site URL** and **Redirect URLs** to the production HTTPS domain once deployed.
4. Consider Cloudflare Workers Paid Plan (`$5/month`) for production CPU headroom (`30s–5m` vs `10 ms` Free limit) and Supabase Pro Plan for HaveIBeenPwned leaked password protection and custom SMTP.

---

## 6. Phase 6: Native Android Mobile & Tablet Application (`mobile/`)

- **Architecture:** Isolated genuine React Native (`0.88.1`) + Expo SDK `58` (`expo@~58.1.1`) TypeScript strict-mode native Android app under `mobile/` (`Retail Desk`, `com.branhox.retaildesk`, version `1.0.0`, `versionCode: 1`). Zero WebView wrapper, zero Capacitor, zero PWA shortcut, zero Expo Go runtime dependency.
- **Root Web & Cloudflare Isolation:** Excluded `mobile/` from root `tsconfig.json`, `eslint.config.mjs`, Tailwind CSS v4 (`@source not "../../mobile"` in `src/app/globals.css`), Next.js file tracing (`outputFileTracingExcludes` in `next.config.ts`), and `.gitignore` (mobile build outputs, keystores, APKs, local `.env*`). Root Cloudflare Workers bundle remains clean (`Total Upload: 6125.15 KiB / gzip: 1220.58 KiB`).
- **Scoped Native Bearer-Token Auth Layer (Backend):**
  - Updated `src/lib/supabase/server.ts`, `src/lib/auth/session.ts`, `src/lib/data/repository.ts`, and `src/lib/data/supabase-store.ts` to support opt-in `{ allowBearer: true }` ONLY on BA/Auth routes (`/api/auth/me`, `/api/auth/logout`, `/api/ba/dashboard`, `/api/registrations`).
  - Strictly enforces GoTrue server verification + RLS + `role === 'ba'` + `is_active === true` (Admins receive `403` on mobile routes; `/api/admin/*` remains strictly web-cookie-only and rejects all Bearer tokens with `401`).
  - `POST /api/auth/logout` with Bearer token invokes `revoke_staff_sessions` so logout immediately revokes all active server sessions.
- **All 11 Native Screens Implemented:** Native splash & adaptive icon, Secure BA login, BA dashboard, Customer registration form (Step 1/2 with live Pakistani CNIC formatter, mandatory manual coupon allowing duplicates, globally unique invoices, mandatory consent), Review screen (Step 2/2 with masked CNIC, offline block, double-tap lock, idempotency retry safety), Success confirmation (authoritative `REG-XXXX` + hardware back override + instant plaintext draft wipe), My Registrations with debounced search & tablet Master-Detail, Read-only Registration Details, Staff Profile, Secure Logout modal, and Network Unavailable / Session Expired states.
- **Adaptive Phone & Tablet Layouts:** Supports portrait & landscape across Android smartphones (bottom nav, single column) and 7"/8"/10"+ Android tablets (deep navy left sidebar rail `210–236dp`, 2-column form, split dashboard, Master-Detail records).
- **Customer Data Protection on Device:** Hardware-backed `expo-secure-store` via `ChunkedSecureStoreAdapter` (safely splits >2,048-byte Supabase sessions without plaintext AsyncStorage fallback), zero local persistence of customer PII or offline queues, `expo-screen-capture` (`usePreventScreenCapture()`) active across all BA screens, `android:allowBackup="false"`, minimal permissions (`INTERNET`, `ACCESS_NETWORK_STATE`; camera/location/mic/storage explicitly stripped via `tools:node="remove"`), HTTPS-only enforcement in production.
- **Verification Results:**
  - `mobile`: `npm run typecheck` (0 errors), `npm test` (15/15 unit tests passed), `npm run export:android` (3,618 modules compiled to `6.6 MB` Hermes bytecode `.hbc`), `npx expo prebuild --platform android --no-install` verified generated `AndroidManifest.xml`, `build.gradle` (`com.branhox.retaildesk`, `1.0.0`, `versionCode 1`), adaptive icons, and splash drawables.
  - Live Supabase E2E (`xlvbpiapoewmfhmimqkx`): **24/24** Phase 6 Mobile Bearer-Token E2E & security checks passed (`scripts/e2e-mobile-bearer-verify.mjs`) AND **91/91** full Web & Supabase regression checks passed (`scripts/e2e-supabase-verify.mjs`), with verified cleanup (`0` synthetic rows; permanent Admin `AD-01` and `admin_password_set_cli` audit log untouched).
  - Comprehensive secrets scan: **0 secret hits** across **351 scanned files** (including `mobile/dist/` Hermes bundle and `.open-next/`).
  - Mobile production `npm audit --omit=dev`: 3 moderate advisories in build-time `@expo/fingerprint -> minimatch` (zero runtime exposure in the Android app; fix requires breaking downgrade to Expo 52).
- **APK Compilation & Emulator Blockers on Current Host (Phase 6 baseline):** Resolved in Phases 7–9 below.

---

## 7. Phase 7: Expo EAS Integration, Cloudflare Runtime Secrets & Initial Release (`v1.0.0`)

- **Expo Project Linked:** `@branhox-private-limited/retail-desk` (Project ID `2455fa6c-6a29-4d08-bf4b-d2e18cc1ce82`, Organization `branhox-private-limited`, Owner `odiwspakistan`).
- **EAS Build Environment & Upload Hardening:**
  - Configured `mobile/app.config.ts` (`owner`, `slug`, `extra.eas.projectId`) and `mobile/eas.json` (`"environment": "production"`, `buildType: "apk"`).
  - Configured EAS `production` public variables (`EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`).
  - Added root `.easignore` (anchored rules) verified via `eas build:inspect --stage archive` to exclude `.env*`, server code, `node_modules`, and build artifacts from EAS upload archives (`1.6 MB` clean upload).
- **Cloudflare Runtime Secrets Resolved:** Bound `SUPABASE_SERVICE_ROLE_KEY`, `CNIC_ENCRYPTION_KEY`, and `APP_HMAC_SECRET` directly via `npx wrangler secret put` on production Worker `dolmen-retail-desk` (preserving exact encryption/HMAC keys). Live production verification passed `115/115` (`91/91` web + `24/24` mobile Bearer).
- **Initial Signed APK (`v1.0.0`):** EAS Build `2ad5acef-e36a-4e9c-baad-d432f5f26dd0` (`versionCode: 1`, `Build Credentials HxPeLomx6j`, RSA 2048-bit cert SHA-256 `02fabdc7d5f866a035ae339d5e93b93b6cc36dfd9b529467a4da5b6b6b43113f`).

---

## 8. Phase 8: Autonomous Android APK Acceptance Audit (`v1.0.0`)

- Installed OpenJDK 17, Android SDK (`platform-tools`, `build-tools 36.0.0`, `emulator 37.2.13.0`, `system-images;android-28;default;arm64-v8a`) on Apple Silicon (`arm64`) and tested the actual signed `RetailDesk-v1.0.0.apk` on both Android Smartphone (`1080×2400 @ 420dpi`) and 10-inch Tablet (`Nexus 10`, `2560×1600 @ 320dpi`) emulators against live production (`https://dolmen-retail-desk.branhox.workers.dev`).
- Identified 3 defects on `v1.0.0`:
  1. **Bug 1 (High — Hardware Back & Customer Privacy):** Pressing Android hardware Back on `RegistrationSuccessScreen` returned to a still-mounted `register.tsx` holding the previous customer's plaintext CNIC/name/email in `react-hook-form` local state.
  2. **Bug 2 (High — Registration Confirmation Race):** Clearing `draft` in `review.tsx` before navigation settled allowed `useEffect(!draft -> router.replace('/(ba)/register'))` to race ahead of `/(ba)/success` and bounce the BA to a blank registration form.
  3. **Bug 3 (Minor — Landscape Safe-Area):** Login screen `Staff portal` badge clipped slightly behind the right-side 3-button Android navigation bar in smartphone landscape.

---

## 9. Phase 9: Final Bug Fixes, Release Upgrade (`v1.0.1`) & Acceptance Verification

- **Root-Cause Fixes Implemented:**
  - Added pure state & navigation module `mobile/src/lib/registration-flow.ts` (`transitionSetDraft`, `transitionMarkSubmitted`, `transitionStartNewRegistration`, `transitionClearAllSensitive`, `buildRegistrationFormDefaults`, `getReviewScreenGuardRedirect`, `computeSafeHorizontalPadding`, and Expo Router 58 / React Navigation v7 complete-state `buildBaStackResetState`).
  - **Bug 1 & Bug 2:** `RegistrationDraftContext` now tracks `phase: 'editing' | 'submitted'` and `formVersion`. On authoritative save, `review.tsx` sets `navigatedToSuccessRef.current = true`, atomically wipes `draft` and bumps `formVersion`, and dispatches a complete-state `navigation.reset` (`stale: false`, `key`, `routeNames`, `routeKeySeq`, preserving existing `index` key) transitioning `[index, register, review] -> [index, success]`. `register.tsx` resets `react-hook-form` whenever `!draft` or `formVersion` changes while preserving draft data on intentional `Edit details` return or failed submission (`409`/network error). `success.tsx` overrides hardware Back and action buttons to reset cleanly to `[index]` or `[index, register]`.
  - **Bug 3:** Applied horizontal safe-area insets (`insets.left`, `insets.right`) via `computeSafeHorizontalPadding` across `login.tsx`, `session-expired.tsx`, and smartphone `AdaptiveBaShell.tsx`.
- **Automated Regression Verification:** `mobile`: `npm run typecheck` (0 errors), `npm test` (**19/19** passed across 5 files including live `expo-router@58.0.34` `StackRouter` verification), `npm run export:android` (clean Hermes `.hbc`).
- **Signed Release APK (`v1.0.1`, `versionCode: 2`):**
  - **EAS Build ID:** `fffdf29f-9fe3-4da1-b569-f1595c4fe7a0`
  - **Artifact URL:** `https://expo.dev/artifacts/eas/ay7DOmoNe-k2UpucvU1Nls_bYK84uzQ75_pqPShng5w.apk`
  - **Local File (git-ignored):** `mobile/RetailDesk-v1.0.1.apk` (`102,923,373 bytes` / `98.16 MB`, SHA-256 `84718b7dd02634cb4a38f6ea6728535d87b9f9554e4fc4f9a50f391f0e8d6315`)
  - **Signing Verification:** `apksigner verify` PASSED (APK Signature Scheme v2, RSA 2048-bit, identical certificate SHA-256 `02fabdc7d5f866a035ae339d5e93b93b6cc36dfd9b529467a4da5b6b6b43113f` as `v1.0.0`).
  - **Secret Audit:** 1,275 ZIP entries scanned — **0** server-side secrets.
- **Autonomous Emulator Acceptance Testing (`v1.0.1`, Android 9 API 28):**
  - Verified clean in-place upgrade `v1.0.0 -> v1.0.1` (`adb install -r`) on both Smartphone and 10-inch Tablet.
  - Complete 25-test acceptance suite (**19/19 smartphone + 6/6 10-inch tablet**) PASSED, including `FLAG_SECURE` enforcement, both landscape rotation directions (`rot 1` & `rot 3`), draft preservation on `409` duplicate invoice failure, Hardware Back -> Dashboard with 0 residual PII, live Admin deactivation/password reset invalidation, Admin web dashboard & CSV export sync, and `logcat` audit (`0` crashes, `0` ANRs, `0` PII leaks, `0` React Navigation warnings).
  - **20/20** consecutive repeated registration stress test (**10/10 smartphone + 10/10 10-inch tablet** across portrait & landscape orientations) confirmed `Registration saved` + `REG-XXXX` on 20/20 runs.
  - Note: Testing on Android 14/15 emulator system images was blocked by host free disk space (`~3.4 GB` free on `/System/Volumes/Data`); physical Android smartphone & 10-inch tablet field testing (including gesture navigation & Android 14/15) remains recommended prior to full mall rollout.

---

## 10. Production Release `v1.0.2` (`versionCode: 3`) — Screen-Capture Policy & Search UX Polish

- **Owner-Approved Screen-Capture Policy (Permanent Production Requirement):**
  - Permanently removed `expo-screen-capture`, `usePreventScreenCapture()`, and `FLAG_SECURE` enforcement from `mobile/src/components/AdaptiveBaShell.tsx` and uninstalled `expo-screen-capture` from `mobile/package.json` / `mobile/package-lock.json` (`android.permission.DETECT_SCREEN_CAPTURE` confirmed absent in compiled APK).
  - Standard Android screenshots, screen recording, and screen sharing are now permitted across all authenticated BA screens.
  - Updated `mobile/app/(ba)/profile.tsx` device security summary so copy accurately reflects active controls without stale screen-capture blocking language.
  - All other security controls remain strictly enforced: server-side AES-256-GCM CNIC encryption and UI masking (`•••••-•••••••-X`), Android Keystore `SecureStore` session chunking, BA-only Bearer auth, RLS & own-record isolation, instant session revocation, post-submission draft/form wipe, `android:allowBackup="false"`, and zero server secrets in the APK.
- **Search Keyboard Single-Tap UX Fix (`mobile/app/(ba)/records.tsx`):**
  - Added `keyboardShouldPersistTaps="handled"` and `keyboardDismissMode="on-drag"` to `<FlatList>` (and `keyboardShouldPersistTaps="handled"` to the tablet Master-Detail `<ScrollView>`) plus `Keyboard.dismiss()` inside `handleSelectRecord()`. Tapping a filtered registration while the soft keyboard is open now opens Registration Detail (smartphone) or switches the active Master-Detail pane (tablet) immediately on the first tap.
- **Signed Release APK (`v1.0.2`, `versionCode: 3`):**
  - **EAS Build ID:** `93ae1f9e-23c2-4f16-8f64-a603ecc5ae77`
  - **Artifact URL:** `https://expo.dev/artifacts/eas/2Kc7noPYhClOUar-B4ffHTagk8t3Hg1Ipc0mwFBYK4o.apk`
  - **Local File (git-ignored):** `mobile/RetailDesk-v1.0.2.apk` (`102,919,305 bytes` / `98.15 MB`, SHA-256 `14f81513d2608af178c7861e281c637bebde21aa3ae05bf357f57ffdb251198c`)
  - **Signing Verification:** `apksigner verify` PASSED (APK Signature Scheme v2, RSA 2048-bit, identical certificate SHA-256 `02fabdc7d5f866a035ae339d5e93b93b6cc36dfd9b529467a4da5b6b6b43113f` as `v1.0.0` & `v1.0.1`).
  - **Secret & Permission Audit:** `1,275` ZIP entries scanned — **0** server secrets; `DETECT_SCREEN_CAPTURE` cleanly removed.
- **Autonomous Emulator Acceptance Verification (`v1.0.2`, Android 9 API 28):**
  - In-place `v1.0.1 -> v1.0.2` upgrade (`adb install -r`) PASSED on both Smartphone and 10-inch Tablet.
  - Complete **25/25** acceptance suite (**19/19 smartphone + 6/6 10-inch tablet**) PASSED, including zero `FLAG_SECURE`, verified non-black native PNG screenshots across all authenticated BA screens (17 captures total), verified zero-black-frame portrait & landscape `adb emu screenrecord` videos on both devices, single-tap search result opening with keyboard open (`mInputShown=true` verified) on both smartphone and tablet Master-Detail, all 3 Phase 8 bug fixes preserved, `0` crashes/ANRs/PII leaks in `logcat`, and clean targeted production cleanup.
  - Unexecuted scope: Android 14/15 emulator system image remains blocked by host free disk space (`~1.4 GB` free), and guest-side `adb shell screenrecord` returns Android 9 arm64 AOSP `OMX err=-38` globally across all apps (verified via host-accelerated `adb emu screenrecord` instead; physical Android device & Android 13/14/15 `adb shell screenrecord` / Quick Settings screen recorder check remains recommended).
