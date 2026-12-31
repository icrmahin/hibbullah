/**
 * Offline regression checks for the UUID-based administrator allowlist and MFA gate.
 * Live Auth/DB behavior is covered by verify-allowlist-live.mjs and verify-edge-function.mjs.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const migration = readFileSync('supabase/migrations/20261230010000_require_verified_admin_email.sql', 'utf8')
const helper = readFileSync('supabase/lib/admin-allowlist.mjs', 'utf8')
const auth = readFileSync('src/providers/AuthProvider.tsx', 'utf8')
const screen = readFileSync('src/app/admin-mfa.tsx', 'utf8')

let passed = 0
let total = 0
const check = (name, fn) => {
  total += 1
  try {
    fn()
    console.log(`  PASS  ${name}`)
    passed += 1
  } catch (error) {
    console.log(`  FAIL  ${name}\n        ${error.message.split('\n')[0]}`)
    process.exitCode = 1
  }
}

console.log('=== administrator authorization: UUID + verified email + AAL2 ===\n')

check('admin membership is stored as an Auth UUID foreign key', () => {
  assert.match(migration, /create table if not exists public\.admin_allowlist[\s\S]*?user_id uuid primary key references auth\.users\(id\)/i)
})

check('known owner invitations are private and require verified email claim', () => {
  assert.match(migration, /create table if not exists public\.admin_invites[\s\S]*?revoke all on table public\.admin_invites from public, anon, authenticated/i)
  assert.match(migration, /if new\.email_confirmed_at is not null[\s\S]*?claim_admin_invite\(new\.id, new\.email\)/i)
})

check('admin database authorization requires AAL2 and UUID membership', () => {
  assert.match(migration, /auth\.jwt\(\)->>'aal' = 'aal2'[\s\S]*?public\.is_admin_account\(\)/i)
  assert.match(migration, /join public\.admin_allowlist a on a\.user_id = u\.id/i)
})

check('admin JWT claims are not issued at AAL1', () => {
  assert.match(migration, /event->'claims'->>'aal' = 'aal2'/)
})

check('client auth has no email allowlist or fallback', () => {
  assert.doesNotMatch(auth, /ADMIN_EMAILS|isEmailAllowlisted/)
})

check('auth state distinguishes admin identity from missing MFA', () => {
  assert.match(auth, /checkIsAdminAccountRpc/)
  assert.match(auth, /setRequiresAdminMfa\(adminAccount && !mfaVerified\)/)
})

check('admin UI is gated until TOTP verification', () => {
  assert.match(screen, /auth\.mfa\.enroll/)
  assert.match(screen, /auth\.mfa\.challenge/)
  assert.match(screen, /auth\.mfa\.verify/)
})

check('test admin grants are restricted to disposable test identities', () => {
  assert.match(helper, /grantTestAdmin only accepts disposable @hibbullah\.test accounts/)
  assert.match(helper, /insert into public\.admin_allowlist \(user_id\)/)
})

check('test sign-in elevates only allowlisted test accounts to AAL2', () => {
  assert.match(helper, /rpc\/is_admin_account/)
  assert.match(helper, /factors\/\$\{factorId\}\/challenge/)
  assert.match(helper, /factors\/\$\{factorId\}\/verify/)
})

check('cleanup preserves legitimate extra UUID admins', () => {
  assert.match(helper, /where lower\(u\.email\) like '%@hibbullah\.test'/)
  assert.match(helper, /Only disposable test identities are removed/)
})

check('audit-log clearing is protected by AAL2 authorization', () => {
  assert.match(migration, /if not public\.is_admin\(\) then[\s\S]*?delete from public\.audit_entries/)
  assert.match(migration, /revoke all on function public\.clear_audit_entries\(\) from public, anon/)
})

console.log(process.exitCode ? `\n=== ${total - passed} of ${total} CHECKS FAILED ===` : `\n=== ALL ${passed} CHECKS PASSED ===`)
