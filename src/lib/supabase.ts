import { createClient } from '@supabase/supabase-js'
import AsyncStorage from '@react-native-async-storage/async-storage'
import * as SecureStore from 'expo-secure-store'
import { Platform } from 'react-native'

const rawSupabaseUrl = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').trim()
const supabaseAnonKey = (process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '').trim()

function resolveSupabaseUrl(rawUrl: string): string {
  // Local `supabase start` default. Only used when env var is absent, not when it's wrong.
  if (!rawUrl) {
    return 'http://127.0.0.1:54321'
  }

  // #1 cause of "Invalid supabaseUrl": JWT / anon key pasted into the URL field.
  // e.g. EXPO_PUBLIC_SUPABASE_URL=eyJhbGciOi... instead of https://xyz.supabase.co
  if (rawUrl.startsWith('eyJ')) {
    throw new Error(
      'Invalid EXPO_PUBLIC_SUPABASE_URL: looks like a JWT, not a URL. ' +
        'You pasted the anon/publishable key into the URL field. ' +
        'Fix .env: EXPO_PUBLIC_SUPABASE_URL=https://YOUR_REF.supabase.co ' +
        'and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_... (or eyJ... anon key). ' +
        'Then restart with: npx expo start --clear',
    )
  }

  let parsed: URL
  try {
    parsed = new URL(rawUrl)
  } catch {
    throw new Error(
      `Invalid EXPO_PUBLIC_SUPABASE_URL: "${rawUrl}". Must be a valid HTTP or HTTPS URL, ` +
        'e.g. https://YOUR_REF.supabase.co for cloud or http://127.0.0.1:54321 for local. ' +
        'Then restart with: npx expo start --clear',
    )
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(
      `Invalid EXPO_PUBLIC_SUPABASE_URL: "${rawUrl}". Must start with http:// or https://, ` +
        'e.g. https://YOUR_REF.supabase.co. Then restart with: npx expo start --clear',
    )
  }

  return rawUrl
}

const supabaseUrl = resolveSupabaseUrl(rawSupabaseUrl)

if (!supabaseAnonKey) {
  throw new Error(
    'Missing EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: set it in .env to your Supabase ' +
      'publishable/anon key (sb_publishable_... or eyJ...). Then restart with: npx expo start --clear',
  )
}

// SSR/static-rendering (expo export, node) has no window — AsyncStorage will throw "window is not defined".
// On web, let Supabase use its default (localStorage) via undefined. On native, use AsyncStorage.
const isWeb = Platform.OS === 'web'
const isSSR = typeof window === 'undefined'

// Supabase refresh tokens belong in Android Keystore / iOS Keychain, not plaintext
// AsyncStorage. Split large session payloads to stay below Keychain item-size limits.
const SECURE_CHUNK_SIZE = 1800
const CHUNK_MARKER = '__HIBBULLAH_SECURE_CHUNKS__:'

const secureSessionStorage = {
  async getItem(key: string): Promise<string | null> {
    const stored = await SecureStore.getItemAsync(key)
    if (stored === null) {
      // One-time migration for users upgrading from the previous AsyncStorage session store.
      const legacy = await AsyncStorage.getItem(key)
      if (legacy === null) return null
      await secureSessionStorage.setItem(key, legacy)
      await AsyncStorage.removeItem(key)
      return legacy
    }
    if (!stored.startsWith(CHUNK_MARKER)) {
      await AsyncStorage.removeItem(key)
      return stored
    }

    const count = Number(stored.slice(CHUNK_MARKER.length))
    if (!Number.isInteger(count) || count < 1 || count > 20) return null
    const chunks = await Promise.all(
      Array.from({ length: count }, (_, index) =>
        SecureStore.getItemAsync(`${key}.chunk.${index}`),
      ),
    )
    if (chunks.some((chunk) => chunk === null)) return null
    await AsyncStorage.removeItem(key)
    return (chunks as string[]).join('')
  },

  async setItem(key: string, value: string): Promise<void> {
    const previous = await SecureStore.getItemAsync(key)
    const previousCount = previous?.startsWith(CHUNK_MARKER)
      ? Number(previous.slice(CHUNK_MARKER.length))
      : 0

    if (value.length <= SECURE_CHUNK_SIZE) {
      await SecureStore.setItemAsync(key, value)
    } else {
      const chunks = value.match(new RegExp(`[\\s\\S]{1,${SECURE_CHUNK_SIZE}}`, 'g')) ?? []
      await Promise.all(
        chunks.map((chunk, index) =>
          SecureStore.setItemAsync(`${key}.chunk.${index}`, chunk),
        ),
      )
      await SecureStore.setItemAsync(key, `${CHUNK_MARKER}${chunks.length}`)
    }

    if (previousCount > 0) {
      const keep = value.length > SECURE_CHUNK_SIZE
        ? Math.ceil(value.length / SECURE_CHUNK_SIZE)
        : 0
      await Promise.all(
        Array.from({ length: Math.max(0, previousCount - keep) }, (_, offset) =>
          SecureStore.deleteItemAsync(`${key}.chunk.${keep + offset}`),
        ),
      )
    }
    await AsyncStorage.removeItem(key)
  },

  async removeItem(key: string): Promise<void> {
    const stored = await SecureStore.getItemAsync(key)
    if (stored?.startsWith(CHUNK_MARKER)) {
      const count = Number(stored.slice(CHUNK_MARKER.length))
      if (Number.isInteger(count) && count > 0 && count <= 20) {
        await Promise.all(
          Array.from({ length: count }, (_, index) =>
            SecureStore.deleteItemAsync(`${key}.chunk.${index}`),
          ),
        )
      }
    }
    await SecureStore.deleteItemAsync(key)
    await AsyncStorage.removeItem(key)
  },
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    ...(isWeb || isSSR ? {} : { storage: secureSessionStorage }),
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
})

/**
 * A second, throwaway client used only to check a credential (e.g. "enter your
 * current password" before changing it). It never persists a session, so
 * verifying a password cannot disturb the signed-in session or write tokens to
 * storage.
 */
export function createCredentialCheckClient() {
  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storage: undefined,
    },
  })
}