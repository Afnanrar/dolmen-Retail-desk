import fs from 'node:fs';
import path from 'node:path';

const migrationsDir = path.resolve(process.cwd(), 'supabase/migrations');
const files = fs
  .readdirSync(migrationsDir)
  .filter((f) => f.endsWith('.sql'))
  .sort();

if (files.length < 2) {
  console.error('Expected at least 2 SQL migration files.');
  process.exit(1);
}

const fullSql = files
  .map((f) => fs.readFileSync(path.join(migrationsDir, f), 'utf8'))
  .join('\n');

const requiredChecks = [
  ['staff_profiles table', /CREATE TABLE IF NOT EXISTS public\.staff_profiles/],
  ['customer_registrations table', /CREATE TABLE IF NOT EXISTS public\.customer_registrations/],
  ['registration_invoices table', /CREATE TABLE IF NOT EXISTS public\.registration_invoices/],
  ['audit_logs table', /CREATE TABLE IF NOT EXISTS public\.audit_logs/],
  ['unique registration_ref', /registration_ref text NOT NULL UNIQUE/],
  ['unique invoice_normalized', /invoice_normalized text NOT NULL UNIQUE/],
  ['idempotency_key unique', /idempotency_key uuid NOT NULL UNIQUE/],
  ['duplicate coupons allowed (unique constraint dropped)', /DROP CONSTRAINT IF EXISTS customer_registrations_coupon_normalized_key/],
  ['non-unique coupon search index', /CREATE INDEX IF NOT EXISTS idx_registrations_coupon_normalized/],
  ['transactional RPC', /CREATE OR REPLACE FUNCTION public\.create_customer_registration/],
  ['RLS enabled on staff_profiles', /ALTER TABLE public\.staff_profiles ENABLE ROW LEVEL SECURITY/],
  ['RLS enabled on customer_registrations', /ALTER TABLE public\.customer_registrations ENABLE ROW LEVEL SECURITY/],
  ['RLS enabled on registration_invoices', /ALTER TABLE public\.registration_invoices ENABLE ROW LEVEL SECURITY/],
  ['RLS enabled on audit_logs', /ALTER TABLE public\.audit_logs ENABLE ROW LEVEL SECURITY/],
  ['initPlan auth.uid() wrapper', /\(SELECT auth\.uid\(\)\)/],
  ['SECURITY DEFINER search_path', /SET search_path = public, pg_temp/],
  ['anon & authenticated write privileges revoked', /REVOKE ALL ON public\.customer_registrations FROM PUBLIC, anon, authenticated/],
  ['RPC restricted to service_role only', /REVOKE ALL ON FUNCTION public\.create_customer_registration[\s\S]*FROM anon, authenticated/],
  ['column-level SELECT excludes cnic_encrypted/cnic_hash', /GRANT SELECT \([\s\S]*cnic_masked[\s\S]*\) ON public\.customer_registrations TO authenticated/],
  ['FORCE RLS enabled', /FORCE ROW LEVEL SECURITY/],
  ['private live auth session helper', /CREATE OR REPLACE FUNCTION private\.has_active_auth_session\(\)/],
  ['staff deactivation session revocation trigger', /CREATE TRIGGER trg_staff_profiles_revoke_sessions/],
  ['service_role-only session revocation RPC', /REVOKE ALL ON FUNCTION public\.revoke_staff_sessions\(uuid\) FROM PUBLIC, anon, authenticated/],
  ['RPC transaction locks staff row FOR SHARE and enforces role & session', /FOR SHARE[\s\S]*STAFF_ROLE_NOT_AUTHORIZED[\s\S]*STAFF_SESSION_INACTIVE/],
];

let failed = false;
for (const [label, regex] of requiredChecks) {
  if (!regex.test(fullSql)) {
    console.error(`FAIL: Missing ${label}`);
    failed = true;
  } else {
    console.log(`PASS: ${label}`);
  }
}

if (failed) {
  process.exit(1);
}
console.log(`\nValidated ${files.length} migration files successfully.`);
