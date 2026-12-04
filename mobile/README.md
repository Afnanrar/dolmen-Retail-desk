# Retail Desk — Native Android Application (Dolmen Mall Lahore)

Native React Native / Expo Android smartphone and tablet application for Brand Ambassadors (BAs) operating at **Dolmen Mall Lahore**, built by **BranHox Private Limited**.

- **App Display Name:** `Retail Desk`
- **Android Application ID:** `com.branhox.retaildesk`
- **Version:** `1.0.2` (`versionCode: 3`)
- **Expo Project:** `@branhox-private-limited/retail-desk` (`2455fa6c-6a29-4d08-bf4b-d2e18cc1ce82`)
- **Backend API:** `https://dolmen-retail-desk.branhox.workers.dev` (reuses the live Next.js + Cloudflare Workers backend and Supabase project `Dolman`)
- **Role Scope:** Strictly **Active Brand Ambassadors only** (`role = 'ba'`). Administrators continue using the web Admin dashboard; Admin accounts are rejected (`403`) on mobile API endpoints.

---

## 1. Architecture & Technology Stack

- **Framework:** React Native `0.88.1` + Expo SDK `58` (`expo@~58.1.1`) — genuine native Android UI components (zero WebView wrappers, zero Capacitor, zero PWA shortcuts, zero Expo Go dependency in release builds).
- **Language:** TypeScript strict mode (`strict: true`, `noUncheckedIndexedAccess: true`).
- **Navigation:** Expo Router (`expo-router@~58.0.34`) native stack navigation.
- **Forms & Validation:** `react-hook-form`, `@hookform/resolvers`, `zod` matching exact finalized production business rules.
- **Icons:** Native vector icons via `lucide-react-native` + `react-native-svg`.
- **Encrypted Token Storage:** `expo-secure-store` (Android Keystore) via `ChunkedSecureStoreAdapter` (`mobile/src/lib/secure-storage.ts`) which transparently splits Supabase JWT sessions safely below Android Keystore's 2,048-byte limit without ever falling back to plaintext AsyncStorage.
- **Screen Capture Policy (Owner-Approved):** Standard Android screenshots, screen recording, and screen sharing are permanently permitted across the application (`FLAG_SECURE` and `expo-screen-capture` are not enforced). All customer CNIC values remain masked (`•••••-•••••••-X`) in the UI and encrypted server-side.
- **Connectivity Detection:** `@react-native-community/netinfo` for real-time offline warnings and blocking unverified offline submissions.

---

## 2. Implemented Native Screens (All 11 Required)

1. **Native Splash Screen & App Icon** (`app/index.tsx`, `assets/icon.png`, `assets/adaptive-icon.png`, `assets/splash-icon.png`) — Deep Navy (`#142d36`) splash and Android Adaptive Icon with Emerald Teal shopping-bag mark.
2. **Secure BA Login** (`app/login.tsx`) — Responsive phone/tablet split layout, password visibility toggle, forgot-password admin guidance modal, BA-only enforcement.
3. **BA Dashboard** (`app/(ba)/index.tsx`) — Today's Shopping Worth navy hero card, `Registrations` and `Coupons Recorded` (total entries) KPIs, primary `New customer registration` CTA, `Recent activity` list, pull-to-refresh.
4. **Customer Registration Form — Step 1 of 2** (`app/(ba)/register.tsx`) — Live Pakistani CNIC formatter (`00000-0000000-0`), mandatory manual coupon entry (duplicates permitted), comma-separated invoices (globally unique), PKR shopping worth, mandatory consent checkbox, adaptive 2-column layout on tablets (`>=680dp`).
5. **Registration Review — Step 2 of 2** (`app/(ba)/review.tsx`) — Masked CNIC (`•••••-•••••••-X`), normalized coupon & invoices, offline block, synchronous double-tap lock, retry-safe `idempotencyKey` reuse, authoritative server persistence, and atomic complete-state stack reset (`[index, success]`) preventing confirmation race conditions.
6. **Registration Success Confirmation** (`app/(ba)/success.tsx`) — Authoritative `REG-XXXX` reference, `Submitted` pill, PKT timestamp, hardware back reset to Dashboard (`[index]`), and immediate wipe of both `RegistrationDraftContext` and `react-hook-form` inputs so previous customer plaintext PII can never reappear.
7. **My Registrations with Search** (`app/(ba)/records.tsx`) — Debounced server search (name, coupon, `REG-XXXX`, invoice) with single-tap result selection while the keyboard is open (`keyboardShouldPersistTaps="handled"`), pull-to-refresh, BA own-record isolation, tablet Master-Detail split view (`>=840dp`).
8. **Registration Details (Read-Only)** (`app/(ba)/record-detail.tsx`, `src/components/RegistrationDetailCard.tsx`) — Masked CNIC, zero edit/delete controls, immutable notice.
9. **Staff Profile** (`app/(ba)/profile.tsx`) — BA identity card, assigned location (`Dolmen Mall Lahore`), access scope (`Own submissions only`), device security summary, app version.
10. **Secure Logout** (`app/(ba)/profile.tsx`) — Confirmation modal triggering server-side `POST /api/auth/logout` (`revoke_staff_sessions`), full SecureStore chunk wipe, and in-memory draft purge.
11. **Network Unavailable & Session Expired States** (`src/components/NetworkBanner.tsx`, `app/session-expired.tsx`) — Live offline banner + dedicated session-expired screen triggered immediately on `401` (deactivation, password reset, logout, or expired session).

---

## 3. Adaptive Smartphone & Tablet Design

Evaluated via `computeResponsiveLayout(width, height)` (`mobile/src/hooks/useResponsiveLayout.ts`) in both **portrait and landscape** orientations (`orientation: "default"`):

| Viewport Class | Breakpoint | Navigation | Dashboard | Registration Form | My Registrations |
| --- | --- | --- | --- | --- | --- |
| Android Smartphone Portrait | `< 680dp` | Native Bottom Nav | Single Column | Single Column | List -> Detail Screen |
| Smartphone Landscape | `width >= 680dp, height < 480dp` | Native Bottom Nav | Single Column | 2-Column Fields | List -> Detail Screen |
| 7"–8" Tablet Portrait | `width >= 720dp, height >= 480dp` | Deep Navy Left Sidebar | Stacked Constrained | 2-Column Fields | List -> Detail Screen |
| 7"–8" Tablet Landscape & 10"+ Tablets | `width >= 840dp, height >= 480dp` | Deep Navy Left Sidebar (`210–236dp`) | 2-Column Split | 2-Column Fields | Split Master-Detail |

---

## 4. Security & Data Protection

- **Scoped Native Bearer Authentication:** Mobile signs into Supabase Auth (`signInWithPassword`) and passes `Authorization: Bearer <access_token>` to strictly scoped BA routes (`/api/auth/me`, `/api/auth/logout`, `/api/ba/dashboard`, `/api/registrations`). Every request verifies the JWT with Supabase GoTrue, checks active session validity, enforces RLS, and verifies `role === 'ba'` and `is_active === true`.
- **Admin Endpoints Remain Cookie-Only:** `/api/admin/*` NEVER accepts Bearer tokens. Admin accounts receive `403` on mobile routes.
- **Zero Server Secrets in Mobile Bundle:** Only public `EXPO_PUBLIC_API_BASE_URL`, `EXPO_PUBLIC_SUPABASE_URL`, and `EXPO_PUBLIC_SUPABASE_ANON_KEY` are configured. `SUPABASE_SERVICE_ROLE_KEY`, `CNIC_ENCRYPTION_KEY`, and `APP_HMAC_SECRET` never touch `mobile/`.
- **Zero Persistent Customer PII on Device:** Registration drafts exist strictly in React memory (`RegistrationDraftContext`) and are wiped immediately on submission, logout, or session expiry. No SQLite, AsyncStorage, or offline submission queues exist.
- **Android Hardening:** `android:allowBackup="false"`, minimal permissions (`INTERNET`, `ACCESS_NETWORK_STATE`), camera/location/microphone/storage permissions stripped via `tools:node="remove"`, HTTPS-only enforcement in production builds. Per Owner-approved production policy (`v1.0.2+`), application-level `FLAG_SECURE` / screen-capture blocking is not enforced so standard Android screenshots, recording, and screen sharing remain available.

---

## 5. Environment Setup

Copy `mobile/.env.example` to `mobile/.env` (gitignored) and provide ONLY public client values:

```bash
EXPO_PUBLIC_API_BASE_URL=https://dolmen-retail-desk.branhox.workers.dev
EXPO_PUBLIC_SUPABASE_URL=https://xlvbpiapoewmfhmimqkx.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<public-supabase-anon-key>
EXPO_PUBLIC_BRAND_NAME=Retail Desk
EXPO_PUBLIC_LOCATION_NAME=Dolmen Mall Lahore
EXPO_PUBLIC_VENDOR_NAME=BranHox Private Limited
```

---

## 6. Local Development & Verification Commands

```bash
cd mobile
npm install
npm run typecheck        # TypeScript strict check
npm test                 # Vitest unit tests (validation, SecureStore chunking, breakpoints, formatters)
npm run export:android   # Verify production Metro + Hermes Android bytecode export (mobile/dist/)
npm run prebuild:android # Generate native Android Gradle project (CNG)
```

---

## 7. Building a Standalone Signed Release APK

> **Security Warning:** NEVER commit `.keystore`, `.jks`, `key.properties`, `credentials.json`, or keystore passwords to Git. All of these patterns are excluded in the repository `.gitignore`. Store your release keystore and passwords securely in an offline/encrypted company vault.

### Option A — Recommended: EAS Build (Cloud Signed Standalone APK)

Produces a signed standalone release APK (`buildType: "apk"`) with zero local Android SDK/JDK setup required:

```bash
cd mobile
npm install -g eas-cli   # or use npx eas-cli
npx eas-cli login        # Sign in with BranHox Expo account
# Configure EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in EAS project env vars
npm run build:apk:eas    # Runs: eas build --platform android --profile production
```

EAS manages the Android signing keystore securely (or lets you upload your own existing keystore) and returns a direct download link for the signed release `.apk`.

### Option B — Local Gradle Signed Release APK

**Prerequisites on build machine:**
- OpenJDK 17 (`JAVA_HOME` configured)
- Android SDK (`ANDROID_HOME` configured with Platform Tools + Build Tools)

1. Generate a private release keystore (keep outside the Git repo, e.g., `~/retail-desk-keys/retail-desk-release.keystore`):
   ```bash
   keytool -genkeypair -v -storetype PKCS12 \
     -keystore ~/retail-desk-keys/retail-desk-release.keystore \
     -alias retail-desk-release \
     -keyalg RSA -keysize 2048 -validity 10000
   ```
2. Generate the native Android Gradle project:
   ```bash
   cd mobile
   npm run prebuild:android
   ```
3. Configure signing credentials via local `mobile/android/gradle.properties` (never committed) or Gradle command-line properties, then compile the standalone release APK:
   ```bash
   cd android
   ./gradlew assembleRelease
   ```
4. Output APK path:
   `mobile/android/app/build/outputs/apk/release/app-release.apk`
5. Verify APK signature before field deployment:
   ```bash
   apksigner verify --verbose mobile/android/app/build/outputs/apk/release/app-release.apk
   ```
