import { createClient } from 'jsr:@supabase/supabase-js@2'

const CLOUDINARY_CLOUD_NAME = Deno.env.get('CLOUDINARY_CLOUD_NAME') ?? ''
const CLOUDINARY_API_KEY = Deno.env.get('CLOUDINARY_API_KEY') ?? ''
const CLOUDINARY_API_SECRET = Deno.env.get('CLOUDINARY_API_SECRET') ?? ''

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function hex(bytes: ArrayBuffer): string {
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

async function signCloudinaryParams(params: Record<string, string>): Promise<string> {
  const canonical = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('&')
  const encoder = new TextEncoder()
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(CLOUDINARY_API_SECRET),
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign'],
  )
  return hex(await crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(canonical)))
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
    return json({ error: 'upload_signing_not_configured' }, 500)
  }

  const authorization = request.headers.get('Authorization') ?? ''
  if (!authorization.startsWith('Bearer ')) return json({ error: 'unauthorized' }, 401)

  const userClient = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_ANON_KEY') ?? '',
    { global: { headers: { Authorization: authorization } } },
  )
  const { data: authData, error: authError } = await userClient.auth.getUser()
  const user = authData.user
  if (authError || !user) return json({ error: 'invalid_session' }, 401)
  if (!user.email_confirmed_at) return json({ error: 'verified_email_required' }, 403)

  let payload: { scope?: string; productId?: string; slot?: string }
  try {
    payload = await request.json()
  } catch {
    return json({ error: 'invalid_body' }, 400)
  }

  const timestamp = String(Math.floor(Date.now() / 1000))
  const suffix = `${Date.now().toString(36)}${crypto.randomUUID().replaceAll('-', '').slice(0, 12)}`
  let folder: string
  let publicId: string

  if (payload.scope === 'avatar') {
    folder = 'avatars'
    publicId = `${user.id}-${suffix}`
  } else if (payload.scope === 'product') {
    if (!payload.productId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(payload.productId)) {
      return json({ error: 'invalid_product_id' }, 400)
    }
    if (payload.slot !== 'primary' && payload.slot !== 'secondary') {
      return json({ error: 'invalid_image_slot' }, 400)
    }
    const { data: isAdmin, error: adminError } = await userClient.rpc('is_admin')
    if (adminError || isAdmin !== true) return json({ error: 'admin_required' }, 403)
    folder = 'products'
    publicId = `${payload.productId}-${payload.slot === 'primary' ? 'p' : 's'}${suffix}`
  } else {
    return json({ error: 'invalid_scope' }, 400)
  }

  const params = { folder, public_id: publicId, timestamp }
  const signature = await signCloudinaryParams(params)
  return json({
    cloudName: CLOUDINARY_CLOUD_NAME,
    apiKey: CLOUDINARY_API_KEY,
    folder,
    publicId,
    timestamp,
    signature,
  })
})
