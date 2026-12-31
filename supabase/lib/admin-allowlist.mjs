/**
 * Test-admin lifecycle for the UUID-based administrator allowlist.
 * Test users are added by Auth UUID and always removed from the allowlist in finally blocks.
 */
import { createHmac } from 'node:crypto'

const REF = process.env.HIBBULLAH_SUPABASE_PROJECT_REF || 'xkvjhvwrzfczymbgapip'
const BASE = `https://${REF}.supabase.co`
const MGMT = process.env.HIBBULLAH_SUPABASE_TOKEN
const PUBLISHABLE = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY

export const REAL_ADMINS = ['icrmahin@gmail.com', 'hibbullah82026@gmail.com', 'hibbullah2027@gmail.com']
export const OWNER_FUNCTION = 'admin_allowlist'
export const DERIVED_FUNCTIONS = [
  'is_admin',
  'is_admin_account',
  'handle_new_user',
  'sync_profile_on_email_change',
  'custom_access_token_hook',
  'enforce_profile_role',
  'sync_profile_on_email_confirmation',
  'transition_order_status',
]

async function query(sql) {
  if (!MGMT) throw new Error('Set HIBBULLAH_SUPABASE_TOKEN first.')
  const res = await fetch(`https://api.supabase.com/v1/projects/${REF}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${MGMT}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: sql }),
  })
  const body = await res.text()
  if (!res.ok) throw new Error(`SQL ${res.status}: ${body.slice(0, 400)}`)
  return body.trim()
}

async function authRequest(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(`${BASE}/auth/v1/${path}`, {
    method,
    headers: {
      apikey: PUBLISHABLE,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  let data
  try { data = JSON.parse(text) } catch { data = null }
  if (!res.ok) throw new Error(`Auth ${res.status}: ${text.slice(0, 300)}`)
  return data
}

function base32ToBytes(value) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  let bits = ''
  for (const char of value.replace(/=+$/g, '').toUpperCase()) {
    const index = alphabet.indexOf(char)
    if (index < 0) throw new Error('Invalid TOTP secret.')
    bits += index.toString(2).padStart(5, '0')
  }
  const bytes = []
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2))
  return Buffer.from(bytes)
}

function totp(secret, at = Date.now()) {
  const counter = BigInt(Math.floor(at / 30000))
  const message = Buffer.alloc(8)
  message.writeBigUInt64BE(counter)
  const digest = createHmac('sha1', base32ToBytes(secret)).update(message).digest()
  const offset = digest[digest.length - 1] & 0x0f
  const binary = digest.readUInt32BE(offset) & 0x7fffffff
  return String(binary % 1_000_000).padStart(6, '0')
}

/** Confirm a disposable test account through the privileged test harness. */
export async function confirmTestUser(email) {
  if (!email || !email.toLowerCase().endsWith('@hibbullah.test')) {
    throw new Error('confirmTestUser only accepts disposable @hibbullah.test accounts.')
  }
  const rows = JSON.parse(await query(
    `select id from auth.users where lower(email) = lower('${email.replace(/'/g, "''")}') limit 1`,
  ))
  if (!rows.length) throw new Error(`No Auth user exists for ${email}.`)
  await query(`update auth.users set email_confirmed_at = coalesce(email_confirmed_at, now()) where id = '${rows[0].id}'`)
  return rows[0].id
}

/** Sign in normally, then raise newly-created test admins to AAL2 using a disposable TOTP factor. */
export async function signInTestAdmin(email, password) {
  const session = await authRequest('token?grant_type=password', {
    method: 'POST',
    body: { email, password },
  })
  if (!session?.access_token) throw new Error('Test sign-in did not return an access token.')

  const account = await fetch(`${BASE}/rest/v1/rpc/is_admin_account`, {
    method: 'POST',
    headers: { apikey: PUBLISHABLE, Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
    body: '{}',
  })
  if (!account.ok || (await account.text()) !== 'true') return session

  const factor = await authRequest('factors', {
    method: 'POST',
    token: session.access_token,
    body: { factor_type: 'totp', friendly_name: 'Disposable verification test' },
  })
  const factorId = factor?.id
  const secret = factor?.totp?.secret
  if (!factorId || !secret) throw new Error('Could not enroll disposable TOTP factor.')

  const challenge = await authRequest(`factors/${factorId}/challenge`, {
    method: 'POST',
    token: session.access_token,
    body: {},
  })
  const verified = await authRequest(`factors/${factorId}/verify`, {
    method: 'POST',
    token: session.access_token,
    body: { challenge_id: challenge.id, code: totp(secret) },
  })
  if (!verified?.access_token) throw new Error('TOTP verification did not return an AAL2 session.')
  return { ...session, ...verified, access_token: verified.access_token }
}

export const emailsIn = (definition) =>
  [...new Set(definition.match(/'[^']+@[^']+'/g) ?? [])]

export async function findHardcodedAllowlists() {
  const offenders = []
  for (const fn of DERIVED_FUNCTIONS) {
    const rows = JSON.parse(await query(
      `select pg_get_functiondef(p.oid) as def from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = '${fn}' order by p.oid`,
    ))
    for (const row of rows) {
      const emails = emailsIn(row.def)
      if (emails.length) offenders.push({ function: fn, emails })
    }
  }
  return offenders
}

/** Keep the table aligned with the currently existing owner Auth UUIDs, without adding any email-based authorization. */
export async function sanitise() {
  const emailList = REAL_ADMINS.map((email) => `'${email}'`).join(', ')
  const expected = JSON.parse(await query(
    `select id, email from auth.users where lower(email) in (${emailList})`,
  ))
  if (!expected.length) throw new Error('No existing owner Auth accounts found; refusing to modify the admin allowlist.')

  // Only disposable test identities are removed. Preserve any legitimate UUID admin
  // that an owner added through the database, even if it is not in REAL_ADMINS.
  const stray = JSON.parse(await query(
    `select a.user_id, u.email from public.admin_allowlist a
     join auth.users u on u.id = a.user_id
     where lower(u.email) like '%@hibbullah.test'`,
  ))
  await query(
    `delete from public.admin_allowlist a using auth.users u
     where a.user_id = u.id and lower(u.email) like '%@hibbullah.test'`,
  )
  await query(
    `insert into public.admin_allowlist (user_id)
     select id from auth.users where lower(email) in (${emailList})
     on conflict (user_id) do nothing`,
  )
  const offenders = await findHardcodedAllowlists()
  if (offenders.length) {
    throw new Error(offenders.map((item) => `${item.function}: ${item.emails.join(', ')}`).join('; '))
  }
  return stray.map((row) => row.email ?? row.user_id)
}

export async function grantTestAdmin(email) {
  if (!email || !email.toLowerCase().endsWith('@hibbullah.test')) throw new Error('grantTestAdmin only accepts disposable @hibbullah.test accounts.')
  const userId = await confirmTestUser(email)
  await query(`insert into public.admin_allowlist (user_id) values ('${userId}') on conflict (user_id) do nothing`)
  return userId
}

export async function revokeTestAdmin() {
  return sanitise()
}

export async function promoteProfile(userId) {
  await query(`update public.profiles set name = name where id = '${userId}'`)
}
