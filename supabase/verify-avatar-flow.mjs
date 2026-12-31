/**
 * Signed avatar upload lifecycle against hosted Supabase and Cloudinary.
 * Uses Edge Function credentials only; no Cloudinary API secret is stored in this test.
 */
import { createHash } from 'node:crypto'
import { confirmTestUser } from './lib/admin-allowlist.mjs'

const REF = process.env.HIBBULLAH_SUPABASE_PROJECT_REF || 'xkvjhvwrzfczymbgapip'
const BASE = `https://${REF}.supabase.co`
const PUB = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY
const MGMT = process.env.HIBBULLAH_SUPABASE_TOKEN
const STAMP = Date.now()
const EMAIL = `avatar-${STAMP}@hibbullah.test`
const OTHER_EMAIL = `avatar-other-${STAMP}@hibbullah.test`
const PASSWORD = `Avatar-${STAMP}-Aa1!`

let step = 0
let userId = null
let otherUserId = null
let token = null
let otherToken = null
let firstPublicId = null
let secondPublicId = null
let failed = 0
const check = (ok, message) => {
  console.log(`  ${String(++step).padStart(2)}. ${ok ? 'PASS' : 'FAIL'}  ${message}`)
  if (!ok) failed += 1
}

async function api(path, { method = 'GET', token: bearer, body, headers = {} } = {}) {
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      apikey: PUB,
      Authorization: `Bearer ${bearer ?? PUB}`,
      'Content-Type': 'application/json',
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await response.text()
  let json = null
  try { json = text ? JSON.parse(text) : null } catch {}
  return { status: response.status, text, json }
}

async function management(sql) {
  const response = await fetch(`https://api.supabase.com/v1/projects/${REF}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${MGMT}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: sql }),
  })
  const text = await response.text()
  if (!response.ok) throw new Error(`Management SQL ${response.status}: ${text.slice(0, 250)}`)
  return text
}

function solidPng(red, green, blue) {
  // A minimal one-pixel PNG, encoded through a small, deterministic raw image buffer.
  const raw = Buffer.from([0, red, green, blue])
  const zlib = awaitImportDeflate(raw)
  const chunk = (type, data) => {
    const name = Buffer.from(type)
    const length = Buffer.alloc(4); length.writeUInt32BE(data.length)
    const crcInput = Buffer.concat([name, data])
    let crc = 0xffffffff
    for (const byte of crcInput) {
      crc ^= byte
      for (let i = 0; i < 8; i++) crc = (crc & 1) ? (0xedb88320 ^ (crc >>> 1)) : (crc >>> 1)
    }
    const crcBuf = Buffer.alloc(4); crcBuf.writeUInt32BE((crc ^ 0xffffffff) >>> 0)
    return Buffer.concat([length, name, data, crcBuf])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(1, 0); ihdr.writeUInt32BE(1, 4)
  ihdr[8] = 8; ihdr[9] = 6
  return Buffer.concat([
    Buffer.from([137,80,78,71,13,10,26,10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib),
    chunk('IEND', Buffer.alloc(0)),
  ])
}
function awaitImportDeflate(raw) {
  return requireDeflate(raw)
}
import { deflateSync as requireDeflate } from 'node:zlib'

async function signIn(email, userPassword) {
  const signup = await api('/auth/v1/signup', { method: 'POST', body: { email, password: userPassword } })
  if (![200, 201].includes(signup.status)) throw new Error(`signup failed: ${signup.status} ${signup.text.slice(0, 180)}`)
  const id = await confirmTestUser(email)
  const login = await api('/auth/v1/token?grant_type=password', {
    method: 'POST',
    body: { email, password: userPassword },
  })
  if (login.status !== 200 || !login.json?.access_token) throw new Error(`sign-in failed: ${login.text.slice(0, 180)}`)
  return { id, token: login.json.access_token }
}

async function uploadAvatar(bearer, png) {
  const signed = await api('/functions/v1/create-cloudinary-upload-signature', {
    method: 'POST',
    token: bearer,
    body: { scope: 'avatar' },
  })
  if (signed.status !== 200 || !signed.json?.signature) {
    throw new Error(`upload signing failed: HTTP ${signed.status} ${signed.text.slice(0, 180)}`)
  }
  const params = signed.json
  const form = new FormData()
  form.append('file', new Blob([png], { type: 'image/png' }), 'avatar.png')
  form.append('api_key', params.apiKey)
  form.append('timestamp', String(params.timestamp))
  form.append('signature', params.signature)
  form.append('folder', params.folder)
  form.append('public_id', params.publicId)
  form.append('overwrite', 'false')
  const response = await fetch(`https://api.cloudinary.com/v1_1/${params.cloudName}/image/upload`, {
    method: 'POST',
    body: form,
  })
  const result = await response.json().catch(() => ({}))
  if (!response.ok || !result.secure_url || !result.public_id) {
    throw new Error(`Cloudinary upload failed: HTTP ${response.status} ${JSON.stringify(result).slice(0, 180)}`)
  }
  return result
}

async function saveAvatar(user, bearer, url) {
  const updated = await api(`/rest/v1/profiles?id=eq.${user}`, {
    method: 'PATCH',
    token: bearer,
    body: { avatar_url: url },
    headers: { Prefer: 'return=representation' },
  })
  return updated
}

async function assetHash(url) {
  const response = await fetch(url)
  if (!response.ok) return null
  return createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex')
}

async function deleteAvatar(bearer, publicId) {
  return api('/functions/v1/delete-cloudinary-asset', {
    method: 'POST',
    token: bearer,
    body: { scope: 'avatar', previousPublicId: publicId },
  })
}

console.log('=== signed avatar upload lifecycle ===\n')
try {
  if (!PUB || !MGMT) throw new Error('Set EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY and HIBBULLAH_SUPABASE_TOKEN.')
  const first = await signIn(EMAIL, PASSWORD)
  userId = first.id
  token = first.token
  const second = await signIn(OTHER_EMAIL, PASSWORD)
  otherUserId = second.id
  otherToken = second.token
  check(Boolean(token && otherToken), 'two verified test users can sign in')

  const red = await uploadAvatar(token, solidPng(230, 20, 20))
  firstPublicId = red.public_id
  const firstSave = await saveAvatar(userId, token, red.secure_url)
  check(firstSave.status === 200, 'first avatar URL is saved to the caller profile', `HTTP ${firstSave.status}`)
  const firstHash = await assetHash(red.secure_url)
  check(Boolean(firstHash), 'first signed image is publicly served')

  const green = await uploadAvatar(token, solidPng(20, 220, 20))
  secondPublicId = green.public_id
  const secondSave = await saveAvatar(userId, token, green.secure_url)
  check(secondSave.status === 200, 'replacement avatar URL is saved', `HTTP ${secondSave.status}`)
  const secondHash = await assetHash(green.secure_url)
  check(Boolean(secondHash && secondHash !== firstHash), 'replacement avatar serves different image bytes')

  const removed = await deleteAvatar(token, firstPublicId)
  const removedBody = removed.json ?? {}
  check(removed.status === 200 && removedBody.destroyed === true, 'owner can reclaim the superseded avatar', removed.text.slice(0, 120))

  const foreign = await deleteAvatar(otherToken, secondPublicId)
  check(foreign.status === 200 && foreign.json?.destroyed === false, 'another user cannot delete the owner avatar')

  const profile = await api(`/rest/v1/profiles?id=eq.${userId}&select=avatar_url`, { token })
  check(profile.status === 200 && profile.json?.[0]?.avatar_url === green.secure_url, 'profile still references the replacement avatar')
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  failed += 1
} finally {
  try {
    if (token && firstPublicId) await deleteAvatar(token, firstPublicId)
    if (token && secondPublicId) await deleteAvatar(token, secondPublicId)
    if (MGMT && userId) await management(`delete from auth.users where id = '${userId}'`)
    if (MGMT && otherUserId) await management(`delete from auth.users where id = '${otherUserId}'`)
  } catch (error) {
    console.error('Cleanup failed:', error instanceof Error ? error.message : error)
    failed += 1
  }
}
console.log(failed ? `\n${failed} avatar check(s) failed.` : '\nAll signed avatar checks passed.')
process.exitCode = failed ? 1 : 0
