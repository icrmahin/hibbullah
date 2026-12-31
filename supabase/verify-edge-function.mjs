/**
 * Live verification of signed Cloudinary uploads and authenticated asset deletion.
 * Requires the new Edge Functions to be deployed and the Cloudinary secrets configured.
 */
import { randomUUID } from 'node:crypto'
import { grantTestAdmin, revokeTestAdmin, signInTestAdmin } from './lib/admin-allowlist.mjs'

const REF = process.env.HIBBULLAH_SUPABASE_PROJECT_REF || 'xkvjhvwrzfczymbgapip'
const BASE = `https://${REF}.supabase.co`
const PUBLISHABLE = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY
const MANAGEMENT = process.env.HIBBULLAH_SUPABASE_TOKEN
const EMAIL = `signed-upload-${Date.now()}@hibbullah.test`
const PASSWORD = `SignedUpload-${Date.now()}-Aa1!`

async function api(path, { method = 'GET', token, body } = {}) {
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      apikey: PUBLISHABLE,
      Authorization: `Bearer ${token ?? PUBLISHABLE}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  return { status: response.status, text: await response.text() }
}

async function management(sql) {
  const response = await fetch(`https://api.supabase.com/v1/projects/${REF}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${MANAGEMENT}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: sql }),
  })
  const text = await response.text()
  if (!response.ok) throw new Error(`Management SQL ${response.status}: ${text.slice(0, 250)}`)
  return text
}

let userId = null
let token = null
let uploadedPublicId = null
let failed = 0
const check = (condition, label, detail = '') => {
  console.log(`  ${condition ? 'PASS' : 'FAIL'}  ${label}${detail ? ` — ${detail}` : ''}`)
  if (!condition) failed += 1
}

try {
  if (!PUBLISHABLE || !MANAGEMENT) throw new Error('Set EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY and HIBBULLAH_SUPABASE_TOKEN.')
  const signup = await api('/auth/v1/signup', {
    method: 'POST',
    body: { email: EMAIL, password: PASSWORD },
  })
  check([200, 201].includes(signup.status), 'disposable test account created', `HTTP ${signup.status}`)

  userId = await grantTestAdmin(EMAIL)
  const session = await signInTestAdmin(EMAIL, PASSWORD)
  token = session.access_token
  check(Boolean(token && userId), 'test administrator has an AAL2 session')

  const productId = randomUUID()
  const signed = await api('/functions/v1/create-cloudinary-upload-signature', {
    method: 'POST',
    token,
    body: { scope: 'product', productId, slot: 'primary' },
  })
  const signature = JSON.parse(signed.text || '{}')
  check(
    signed.status === 200 && Boolean(signature.signature && signature.apiKey && signature.cloudName),
    'server issues a signed product upload',
    `HTTP ${signed.status} ${signed.text.slice(0, 100)}`,
  )

  if (signed.status === 200 && signature.signature) {
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64',
    )
    const form = new FormData()
    form.append('file', new Blob([png], { type: 'image/png' }), 'security-test.png')
    form.append('api_key', signature.apiKey)
    form.append('timestamp', String(signature.timestamp))
    form.append('signature', signature.signature)
    form.append('folder', signature.folder)
    form.append('public_id', signature.publicId)
    form.append('overwrite', 'false')
    const uploaded = await fetch(`https://api.cloudinary.com/v1_1/${signature.cloudName}/image/upload`, {
      method: 'POST',
      body: form,
    })
    const uploadBody = await uploaded.json().catch(() => ({}))
    uploadedPublicId = uploadBody.public_id
    check(uploaded.status === 200 && Boolean(uploadedPublicId), 'Cloudinary accepts the signed upload', `HTTP ${uploaded.status}`)

    if (uploadedPublicId) {
      const deleted = await api('/functions/v1/delete-cloudinary-asset', {
        method: 'POST',
        token,
        body: { scope: 'product', productId, previousPublicId: uploadedPublicId },
      })
      const deletedBody = JSON.parse(deleted.text || '{}')
      check(deleted.status === 200 && deletedBody.destroyed === true, 'AAL2 administrator can delete its product asset', deleted.text.slice(0, 100))
    }
  }

  const unauthenticated = await api('/functions/v1/create-cloudinary-upload-signature', {
    method: 'POST',
    body: { scope: 'avatar' },
  })
  check(unauthenticated.status === 401, 'unauthenticated upload signing is rejected', `HTTP ${unauthenticated.status}`)
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  failed += 1
} finally {
  try {
    if (uploadedPublicId && token) {
      // Best-effort cleanup in case the delete assertion failed.
      await api('/functions/v1/delete-cloudinary-asset', {
        method: 'POST',
        token,
        body: { scope: 'product', productId: uploadedPublicId.split('/')[1]?.split('-p')[0], previousPublicId: uploadedPublicId },
      })
    }
  } catch {}
  try {
    await revokeTestAdmin()
    if (userId) await management(`delete from auth.users where id = '${userId}'`)
  } catch (error) {
    console.error('Test cleanup failed:', error instanceof Error ? error.message : error)
    failed += 1
  }
}
console.log(failed ? `\\n${failed} edge security check(s) failed.` : '\\nAll signed-upload checks passed.')
process.exitCode = failed ? 1 : 0
