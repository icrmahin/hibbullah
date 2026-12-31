import { readFileSync } from 'node:fs'
const auth = readFileSync('src/providers/AuthProvider.tsx', 'utf8')
const migration = readFileSync('supabase/migrations/20261230010000_require_verified_admin_email.sql', 'utf8')
const config = readFileSync('supabase/config.toml', 'utf8')
const edge = readFileSync('supabase/functions/delete-cloudinary-asset/index.ts', 'utf8')
const uploadEdge = readFileSync('supabase/functions/create-cloudinary-upload-signature/index.ts', 'utf8')
const storage = readFileSync('src/lib/supabase.ts', 'utf8')
const uploadClient = readFileSync('src/services/storage.ts', 'utf8')
const mfaScreen = readFileSync('src/app/admin-mfa.tsx', 'utf8')
const edgeVerifier = readFileSync('supabase/verify-edge-function.mjs', 'utf8')
const avatarVerifier = readFileSync('supabase/verify-avatar-flow.mjs', 'utf8')
const signup = readFileSync('src/components/auth/UnifiedAuth.tsx', 'utf8')
const sqlSync = readFileSync('supabase/migrations/20261230010000_require_verified_admin_email.sql', 'utf8')
const transitionStart = sqlSync.lastIndexOf('create or replace function public.transition_order_status')
const transition = sqlSync.slice(transitionStart)

const checks = [
  ['client has no email-based admin fallback', !/isEmailAllowlisted|ADMIN_EMAILS/.test(auth) && !/ADMIN_EMAILS|isAdminEmail/.test(signup)],
  ['session hydration identifies administrators through the UUID RPC', /checkIsAdminAccountRpc/.test(auth) && /setRequiresAdminMfa\(adminAccount && !mfaVerified\)/.test(auth)],
  ['password login uses the server-side UUID allowlist', /rpc\('is_admin_account'\)/.test(auth)],
  ['owner email invitations are claimed only after Auth email verification', /create table if not exists public\\.admin_invites/i.test(migration) && /if new\\.email_confirmed_at is not null[\\s\\S]*?perform public\\.claim_admin_invite/i.test(migration)],
  ['admin allowlist uses immutable Auth UUIDs', /create table if not exists public\.admin_allowlist[\s\S]*?user_id uuid primary key references auth\.users\(id\)/i.test(migration)],
  ['admin account lookup requires confirmed email and UUID membership', /join public\.admin_allowlist a on a\.user_id = u\.id[\s\S]*?u\.email_confirmed_at is not null/i.test(migration)],
  ['admin authorization requires AAL2', /auth\.jwt\(\)->>'aal' = 'aal2'[\s\S]*?public\.is_admin_account\(\)/i.test(migration)],
  ['profile role is synchronized after email confirmation', /after update of email, email_confirmed_at on auth\.users/i.test(migration)],
  ['JWT admin claim requires verified UUID membership', /join public\.admin_allowlist a on a\.user_id = u\.id[\s\S]*?u\.email_confirmed_at is not null/i.test(migration)],
  ['allowlist predicate cannot be enumerated by client roles', /revoke all on function public\.is_admin_email\(text\) from public, anon, authenticated/i.test(migration)],
  ['local Auth requires email confirmation', /enable_confirmations = true/.test(config)],
  ['local Auth requires 12-character passwords', /minimum_password_length = 12/.test(config)],
  ['local Auth requires secure password changes', /secure_password_change = true/.test(config)],
  ['local Auth enables TOTP enrollment and verification', /\[auth\.mfa\.totp\][\s\S]*?enroll_enabled = true[\s\S]*?verify_enabled = true/.test(config)],
  ['native Supabase sessions use SecureStore', /storage: secureSessionStorage/.test(storage) && /SecureStore\.setItemAsync/.test(storage)],
  ['existing AsyncStorage sessions are migrated', /AsyncStorage\.getItem\(key\)[\s\S]*?AsyncStorage\.removeItem\(key\)/.test(storage)],
  ['administrator MFA enrollment and challenge UI exists', /auth\.mfa\.enroll[\s\S]*?auth\.mfa\.challenge[\s\S]*?auth\.mfa\.verify/.test(mfaScreen)],
  ['client uploads request a signed server authorization', /create-cloudinary-upload-signature/.test(uploadClient) && /form\.append\('signature'/.test(uploadClient)],
  ['signed upload verifier contains no embedded Cloudinary API secret', !/CLOUDINARY_API_SECRET\\s*=\\s*['\"][^'\"]+['\"]/i.test(edgeVerifier)],
  ['signed avatar verifier contains no embedded Cloudinary API secret', !/CLOUDINARY_API_SECRET\\s*=\\s*['\"][^'\"]+['\"]/i.test(avatarVerifier)],
  ['signed upload endpoint validates admin access and signs with Cloudinary SHA-1', /userClient\.rpc\('is_admin'\)/.test(uploadEdge) && /crypto\.subtle\.digest\([\s\S]*?'SHA-1'[\s\S]*?CLOUDINARY_API_SECRET/.test(uploadEdge)],
  ['Cloudinary deletion uses canonical AAL2 admin RPC', /userClient\.rpc\('is_admin'\)/.test(edge)],
  ['Cloudinary deletion no longer trusts profiles.role', !/profile\?\.role\s*!==\s*'admin'/.test(edge)],
]

let failed = 0
for (const [name, passed] of checks) {
  console.log(`  ${passed ? 'PASS' : 'FAIL'}  ${name}`)
  if (!passed) failed += 1
}
console.log(failed ? '\n' + failed + ' security check(s) failed.' : '\nAll ' + checks.length + ' security checks passed.')
process.exitCode = failed ? 1 : 0
