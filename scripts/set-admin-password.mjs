#!/usr/bin/env node
/**
 * Local Hidden-Input CLI for Setting the Permanent Admin Password
 * Project: Dolmen Mall Lahore – Retail Desk (BranHox Private Limited)
 *
 * Security Properties:
 *   - Uses ONLY runtime Supabase credentials from .env.local
 *     (NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY).
 *   - Reads the password directly from local TTY with terminal echo disabled
 *     so the password never appears on screen, in shell history, or in logs.
 *   - Immediately revokes all prior auth.sessions for the Admin account after
 *     updating the password.
 *   - Never prints or writes any password or secret value.
 */

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { createClient } from '@supabase/supabase-js';

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) {
    throw new Error('.env.local not found in project root.');
  }
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function promptHidden(promptLabel) {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY || !process.stdout.isTTY) {
      reject(
        new Error(
          'Interactive TTY required. Run this command directly in your local terminal.'
        )
      );
      return;
    }

    const stdin = process.stdin;
    const stdout = process.stdout;
    stdout.write(promptLabel);

    let value = '';
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');

    const cleanup = () => {
      stdin.setRawMode(false);
      stdin.pause();
      stdin.removeListener('data', onData);
    };

    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === '\u0003') {
          // Ctrl+C
          cleanup();
          stdout.write('\nAborted.\n');
          process.exit(130);
        } else if (ch === '\r' || ch === '\n') {
          cleanup();
          stdout.write('\n');
          resolve(value);
          return;
        } else if (ch === '\u007f' || ch === '\b') {
          if (value.length > 0) {
            value = value.slice(0, -1);
          }
        } else if (ch >= ' ') {
          value += ch;
        }
      }
    };

    stdin.on('data', onData);
  });
}

function promptText(promptLabel, defaultValue = '') {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    const suffix = defaultValue ? ` [${defaultValue}]` : '';
    rl.question(`${promptLabel}${suffix}: `, (answer) => {
      rl.close();
      resolve((answer.trim() || defaultValue).trim());
    });
  });
}

function validatePasswordStrength(pw) {
  if (pw.length < 12) {
    return 'Password must be at least 12 characters long.';
  }
  if (pw.length > 128) {
    return 'Password must be 128 characters or fewer.';
  }
  const classes = [
    /[a-z]/.test(pw),
    /[A-Z]/.test(pw),
    /[0-9]/.test(pw),
    /[^A-Za-z0-9]/.test(pw),
  ].filter(Boolean).length;
  if (classes < 3) {
    return 'Password must include at least 3 of: lowercase, uppercase, numbers, symbols.';
  }
  return null;
}

async function main() {
  loadEnvLocal();

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      'Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local.'
    );
  }

  const emailArgIdx = process.argv.indexOf('--email');
  let targetEmail =
    emailArgIdx !== -1 && process.argv[emailArgIdx + 1]
      ? process.argv[emailArgIdx + 1].trim().toLowerCase()
      : '';

  if (!targetEmail) {
    targetEmail = (await promptText('Permanent Admin email', 'admin@branhox.com')).toLowerCase();
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: staff, error: staffErr } = await adminClient
    .from('staff_profiles')
    .select('id, staff_code, full_name, email, role, is_active')
    .eq('email', targetEmail)
    .maybeSingle();

  if (staffErr || !staff) {
    throw new Error(`No staff profile found for ${targetEmail}.`);
  }
  if (staff.role !== 'admin' || !staff.is_active) {
    throw new Error(
      `Account ${staff.email} (${staff.staff_code}) is not an active Administrator.`
    );
  }

  console.log(
    `\nSetting permanent password for ${staff.full_name} (${staff.staff_code} · ${staff.email}).`
  );
  console.log(
    'Requirements: minimum 12 characters, at least 3 character classes (upper/lower/number/symbol).'
  );
  console.log('Input is hidden (no characters will be echoed).\n');

  const pw1 = await promptHidden('Enter new permanent password: ');
  const strengthErr = validatePasswordStrength(pw1);
  if (strengthErr) {
    throw new Error(strengthErr);
  }

  const pw2 = await promptHidden('Confirm new permanent password: ');
  if (pw1 !== pw2) {
    throw new Error('Passwords do not match. No changes were made.');
  }

  const { error: updateErr } = await adminClient.auth.admin.updateUserById(
    staff.id,
    { password: pw1 }
  );
  if (updateErr) {
    throw new Error(`Failed to update password: ${updateErr.message}`);
  }

  // Immediately revoke any prior auth sessions for this admin account
  const { error: revokeErr } = await adminClient.rpc('revoke_staff_sessions', {
    p_staff_id: staff.id,
  });
  if (revokeErr) {
    throw new Error(
      `Password updated, but session revocation returned an error: ${revokeErr.message}`
    );
  }

  await adminClient.from('audit_logs').insert({
    actor_id: staff.id,
    actor_role: 'admin',
    action: 'admin_password_set_cli',
    target_type: 'staff_profile',
    target_id: staff.staff_code,
    metadata: { method: 'local_hidden_cli' },
  });

  console.log(
    `\nSuccess: Permanent password updated for ${staff.staff_code} (${staff.email}) and prior sessions revoked.`
  );
  console.log('You may now sign in at http://localhost:3000/login\n');
}

main().catch((err) => {
  console.error(`\nError: ${err.message || err}`);
  process.exit(1);
});
