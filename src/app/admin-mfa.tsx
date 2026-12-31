import React, { useEffect, useState } from 'react'
import { Redirect, useRouter } from 'expo-router'
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import Screen from '../components/common/Screen'
import ScreenHeader from '../components/common/ScreenHeader'
import Button from '../components/common/Button'
import { useAuth } from '../hooks/useAuth'
import { useThemeColors } from '../providers/ThemeProvider'
import { supabase } from '../lib/supabase'
import spacing from '../constants/spacing'
import { radius } from '../constants/sizes'
import { fontFamily, fontSize } from '../constants/typography'

export default function AdminMfaScreen() {
  const router = useRouter()
  const colors = useThemeColors()
  const { session, isAdmin, requiresAdminMfa, refreshUser } = useAuth()
  const [factorId, setFactorId] = useState<string | null>(null)
  const [hasVerifiedFactor, setHasVerifiedFactor] = useState(false)
  const [secret, setSecret] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    supabase.auth.mfa.listFactors().then(({ data, error: listError }) => {
      if (!active) return
      if (listError) {
        setError(listError.message)
        return
      }
      const verified = data.totp.find((factor) => factor.status === 'verified')
      const pending = data.all.find((factor) => factor.factor_type === 'totp' && factor.status === 'unverified')
      setFactorId(verified?.id ?? pending?.id ?? null)
      setHasVerifiedFactor(Boolean(verified))
    })
    return () => { active = false }
  }, [])

  if (!session) return <Redirect href="/(auth)/welcome" />
  if (!isAdmin) return <Redirect href="/(customer)/(tabs)" />
  if (!requiresAdminMfa) return <Redirect href="/(admin)" />

  const beginEnrollment = async () => {
    setBusy(true)
    setError(null)
    try {
      if (factorId && !hasVerifiedFactor) {
        const { error: removeError } = await supabase.auth.mfa.unenroll({ factorId })
        if (removeError) throw removeError
      }
      const { data, error: enrollError } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'Hibbullah administrator',
      })
      if (enrollError) throw enrollError
      setFactorId(data.id)
      setSecret(data.totp.secret)
      setHasVerifiedFactor(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not set up authenticator.')
    } finally {
      setBusy(false)
    }
  }

  const verifyCode = async () => {
    setBusy(true)
    setError(null)
    try {
      let activeFactorId = factorId
      if (!activeFactorId) {
        const { data, error: listError } = await supabase.auth.mfa.listFactors()
        if (listError) throw listError
        activeFactorId = data.totp.find((factor) => factor.status === 'verified')?.id ?? null
      }
      if (!activeFactorId) throw new Error('Set up an authenticator first.')
      const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({
        factorId: activeFactorId,
      })
      if (challengeError) throw challengeError
      const { error: verifyError } = await supabase.auth.mfa.verify({
        factorId: activeFactorId,
        challengeId: challenge.id,
        code: code.trim(),
      })
      if (verifyError) throw verifyError
      await refreshUser()
      router.replace('/(admin)')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The authenticator code could not be verified.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Screen header={<ScreenHeader title="Secure administrator access" onBack={() => router.back()} />}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={[styles.card, { backgroundColor: colors.backgroundAlt }]}>
          <Text style={[styles.title, { color: colors.text }]}>Two-factor authentication</Text>
          <Text style={[styles.body, { color: colors.textMuted }]}>
            Administrator tools require a time-based one-time password. Use an authenticator app such as Google Authenticator, Microsoft Authenticator, or 1Password.
          </Text>

          {!factorId || (!hasVerifiedFactor && !secret) ? (
            <Button title={busy ? 'Preparing...' : 'Set up authenticator'} onPress={beginEnrollment} loading={busy} disabled={busy} fullWidth />
          ) : null}

          {secret ? (
            <View style={styles.secretBlock}>
              <Text style={[styles.label, { color: colors.text }]}>Manual setup key</Text>
              <Text selectable style={[styles.secret, { color: colors.text, backgroundColor: colors.background }]}>
                {secret}
              </Text>
              <Text style={[styles.body, { color: colors.textMuted }]}>
                Add this key to your authenticator as a time-based code, then enter the six-digit code below.
              </Text>
            </View>
          ) : null}

          {(hasVerifiedFactor || secret) ? (
            <>
              <Text style={[styles.label, { color: colors.text }]}>Authenticator code</Text>
              <TextInput
                value={code}
                onChangeText={(value) => setCode(value.replace(/\\D/g, '').slice(0, 6))}
                keyboardType="number-pad"
                maxLength={6}
                placeholder="000000"
                placeholderTextColor={colors.textMuted}
                style={[styles.codeInput, { color: colors.text, backgroundColor: colors.backgroundAlt, borderColor: colors.border }]}
              />
              <Button title={busy ? 'Verifying...' : 'Verify and continue'} onPress={verifyCode} loading={busy} disabled={busy || code.length !== 6} fullWidth />
            </>
          ) : null}

          {error ? <Text style={[styles.error, { color: colors.danger }]}>{error}</Text> : null}
        </View>
      </ScrollView>
    </Screen>
  )
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, justifyContent: 'center', padding: spacing.lg },
  card: { borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  title: { fontFamily: fontFamily.soraSemiBold, fontSize: fontSize.title2 },
  body: { fontFamily: fontFamily.pjsRegular, fontSize: fontSize.body, lineHeight: fontSize.body * 1.5 },
  label: { fontFamily: fontFamily.pjsSemiBold, fontSize: fontSize.caption },
  secretBlock: { gap: spacing.sm },
  secret: { padding: spacing.md, borderRadius: radius.md, fontFamily: 'monospace', letterSpacing: 1.5 },
  codeInput: { borderWidth: 1, borderRadius: radius.md, padding: spacing.md, fontSize: 24, letterSpacing: 8, textAlign: 'center' },
  error: { fontFamily: fontFamily.pjsRegular, fontSize: fontSize.caption },
})
