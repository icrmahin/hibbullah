import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const auth = readFileSync('src/providers/AuthProvider.tsx', 'utf8')
const migration = readFileSync('supabase/migrations/20261230010000_require_verified_admin_email.sql', 'utf8')
const config = readFileSync('supabase/config.toml', 'utf8')
const edge = readFileSync('supabase/functions/delete-cloudinary-asset/index.ts', 'utf8')

const checks = [
  ['client has no email-based admin fallback', !/isEmailAllowlisted|ADMIN_EMAILS/.test(auth)],
  ['session hydration fails closed when is_admin RPC is false or unavailable', /const hardenedIsAdmin = rpcAdmin === true/.test(auth)],
  ['password login fails closed when is_admin RPC is false or unavailable', /const finalIsAdmin = rpcAdmin === true/.test(auth)],
  ['allowlist predicate cannot be enumerated by client roles', /revoke all on function public\\.is_admin_email\\(text\\) from public, anon, authenticated/i.test(migration)],
  ['database admin check requires a confirmed email', /u\.email_confirmed_at is not null[\s\S]*?public\.is_admin_email\(u\.email\)/.test(migration)],
  ['profile role is synchronized after email confirmation', /after update of email, email_confirmed_at on auth\.users/i.test(migration)],
  ['JWT admin claim requires verified email', /u\.email_confirmed_at is not null and public\.is_admin_email\(u\.email\)/.test(migration)],
  ['local Auth requires email confirmation', /enable_confirmations = true/.test(config)],
  ['local Auth requires 12-character passwords', /minimum_password_length = 12/.test(config)],
  ['local Auth requires secure password changes', /secure_password_change = true/.test(config)],
  ['Cloudinary deletion uses canonical is_admin RPC', /userClient\.rpc\('is_admin'\)/.test(edge)],
  ['Cloudinary deletion no longer trusts profiles.role', !/profile\?\.role\s*!==\s*'admin'/.test(edge)],
]

let failed = 0
for (const [name, passed] of checks) {
  console.log(`  ${passed ? 'PASS' : 'FAIL'}  ${name}`)
  if (!passed) failed += 1
}
console.log(failed ? `\\n${failed} security check(s) failed.` : `\\nAll ${checks.length} security checks passed.`)
process.exitCode = failed ? 1 : 0
