import { readFileSync } from 'node:fs'
const auth = readFileSync('src/providers/AuthProvider.tsx', 'utf8')
const migration = readFileSync('supabase/migrations/20261230010000_require_verified_admin_email.sql', 'utf8')
const config = readFileSync('supabase/config.toml', 'utf8')
const edge = readFileSync('supabase/functions/delete-cloudinary-asset/index.ts', 'utf8')
const uploadEdge = readFileSync('supabase/functions/create-cloudinary-upload-signature/index.ts', 'utf8')
const storage = readFileSync('src/lib/supabase.ts', 'utf8')
const uploadClient = readFileSync('src/services/storage.ts', 'utf8')
const mfaScreen = readFileSync('src/app/admin-mfa.tsx', 'utf8')

const checks = [
  ['client has no email-based admin fallback', !/isEmailAllowlisted|ADMIN_EMAILS/.test(auth)],
  ['session hydration fails closed when is_admin RPC is false or unavailable', /const hardenedIsAdmin = rpcAdmin === true/.test(auth)],
  ['password login fails closed when is_admin RPC is false or unavailable', /const finalIsAdmin = rpcAdmin === true/.test(auth)],
  ['allowlist predicate cannot be enumerated by client roles', /revoke all on function public\.is_admin_email\(text\) from public, anon, authenticated/i.test(migration)],
  ['database admin check requires a confirmed email', /u\.email_confirmed_at is not null[\s\S]*?public\.is_admin_email\(u\.email\)/.test(migration)],
  ['profile role is synchronized after email confirmation', /after update of email, email_confirmed_at on auth\.users/i.test(migration)],
  ['JWT admin claim requires verified email', /u\.email_confirmed_at is not null and public\.is_admin_email\(u\.email\)/.test(migration)],
  ['local Auth requires email confirmation', /enable_confirmations = true/.test(config)],
  ['local Auth requires 12-character passwords', /minimum_password_length = 12/.test(config)],
  ['local Auth requires secure password changes', /secure_password_change = true/.test(config)],
  ['local Auth enables TOTP enrollment and verification', /\\[auth\\.mfa\\.totp\\][\\s\\S]*?enroll_enabled = true[\\s\\S]*?verify_enabled = true/.test(config)],
  ['native Supabase sessions use SecureStore', /storage: secureSessionStorage/.test(storage) && /SecureStore\\.setItemAsync/.test(storage)],
  ['existing AsyncStorage sessions are migrated', /AsyncStorage\\.getItem\\(key\\)[\\s\\S]*?AsyncStorage\\.removeItem\\(key\\)/.test(storage)],
  ['administrator MFA enrollment and challenge UI exists', /auth\\.mfa\\.enroll[\\s\\S]*?auth\\.mfa\\.challenge[\\s\\S]*?auth\\.mfa\\.verify/.test(mfaScreen)],
  ['client uploads request a signed server authorization', /create-cloudinary-upload-signature/.test(uploadClient) && /form\\.append\\('signature'/.test(uploadClient)],
  ['signed upload endpoint validates admin access and signs with HMAC', /userClient\\.rpc\\('is_admin'\\)/.test(uploadEdge) && /HMAC.*SHA-1/.test(uploadEdge)],
  ['Cloudinary deletion uses canonical is_admin RPC', /userClient\.rpc\('is_admin'\)/.test(edge)],
  ['Cloudinary deletion no longer trusts profiles.role', !/profile\?\.role\s*!==\s*'admin'/.test(edge)],
]

let failed = 0
for (const [name, passed] of checks) {
  console.log(`  ${passed ? 'PASS' : 'FAIL'}  ${name}`)
  if (!passed) failed += 1
}
console.log(failed ? '\n' + failed + ' security check(s) failed.' : '\nAll ' + checks.length + ' security checks passed.')
process.exitCode = failed ? 1 : 0
