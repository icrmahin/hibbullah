#!/usr/bin/env node
/**
 * Test the district resolver against the real modules, because it decides what a customer
 * is charged.
 *
 * District names are still resolved and validated for address quality, but delivery is
 * now free. The resolver must continue to round-trip every supported district without
 * affecting checkout pricing: every known or unknown district must return a zero fee.
 *
 * The real `districts.ts`, `config.ts` and `deliveryFee.ts` are loaded, not reimplemented.
 * A copy of the fee rule in a test is a second source of truth, and this project already
 * has a check whose entire job is preventing that.
 */
import { loadTsModule, cleanup } from './lib/load-ts-module.mjs'

const results = []
const check = (label, actual, expected) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  results.push({ ok, label, actual, expected })
}

try {
  const { DISTRICTS, resolveDistrict } =
    await loadTsModule('src/constants/districts.ts')
  const { config } = await loadTsModule('src/constants/config.ts')
  const { deliveryFeeForDistrict } = await loadTsModule('src/utils/deliveryFee.ts')

  const FREE = 0
  check('both configured delivery rates are zero', [
    config.deliveryFees.insideDhaka,
    config.deliveryFees.outsideDhaka,
    config.deliveryFee,
  ], [0, 0, 0])

  // ── the list itself is still intact ──────────────────────────────────────────────
  check('the district list still holds 64 entries', DISTRICTS.length, 64)

  // ── every canonical name round-trips ─────────────────────────────────────────────
  const badRoundTrip = DISTRICTS.filter((d) => resolveDistrict(d.name)?.name !== d.name)
  check('every canonical name resolves to itself', badRoundTrip.map((d) => d.name), [])

  // ── case and padding ─────────────────────────────────────────────────────────────
  check('case and padding are forgiven', [
    resolveDistrict('  dhaka  ')?.name,
    resolveDistrict('CHATTOGRAM')?.name,
    resolveDistrict(' boGuRa ')?.name,
  ], ['Dhaka', 'Chattogram', 'Bogura'])

  // ── Bangla, which is how customers actually look for their own district ──────────
  const badBangla = DISTRICTS.filter((d) => resolveDistrict(d.bn)?.name !== d.name)
  check('every Bangla name resolves to its district', badBangla.map((d) => d.name), [])

  // ── a trailing "district" ────────────────────────────────────────────────────────
  check('a trailing "district" is accepted', [
    resolveDistrict('Dhaka District')?.name,
    resolveDistrict('Sylhet District')?.name,
  ], ['Dhaka', 'Sylhet'])

  // ── the pre-2018 spellings still in circulation ────────────────────────────────
  // Named explicitly rather than derived from the table, because the contents of the
  // alias table are a product decision and a test that reads them back proves only that
  // the code agrees with itself. `Daka` is the one that costs money: it is the most
  // likely way a Dhaka customer types their own district, and dropping it would fail
  // the lookup while the field looked like it had accepted the input.
  check('the pre-2018 spellings and Daka resolve', [
    resolveDistrict('Bogra')?.name,
    resolveDistrict('Barisal')?.name,
    resolveDistrict('Jessore')?.name,
    resolveDistrict('Chittagong')?.name,
    resolveDistrict('Comilla')?.name,
    resolveDistrict('Daka')?.name,
  ], ['Bogura', 'Barishal', 'Jashore', 'Chattogram', 'Cumilla', 'Dhaka'])

  // ── the apostrophe, which is the same district written four ways ────────────────
  check("Cox's Bazar resolves however the apostrophe is typed", [
    resolveDistrict("Cox's Bazar")?.name,
    resolveDistrict('Coxs Bazar')?.name,
    resolveDistrict('Cox Bazar')?.name,
    resolveDistrict('cox\'s  bazar')?.name,
  ], ["Cox's Bazar", "Cox's Bazar", "Cox's Bazar", "Cox's Bazar"])

  // ── nonsense is rejected rather than guessed at ─────────────────────────────────
  check('unrecognised text resolves to nothing', [
    resolveDistrict('')?.name,
    resolveDistrict('   ')?.name,
    resolveDistrict('Atlantis')?.name,
    resolveDistrict('Dhakka')?.name,
    resolveDistrict('99')?.name,
    resolveDistrict('dhaka, chattogram')?.name,
    resolveDistrict(null)?.name,
    resolveDistrict(undefined)?.name,
  ], Array(8).fill(undefined))

  // ── delivery pricing is independent of the resolved district ────────────────
  const chargedDistricts = DISTRICTS.filter((d) =>
    deliveryFeeForDistrict(resolveDistrict(d.name)?.name) !== FREE
  )
  check('every known district has free delivery', chargedDistricts.map((d) => d.name), [])

  const chargedUnknown = [
    'Atlantis',
    'Dhakka',
    '   ',
    'dhaka, chattogram',
    '999',
    null,
    undefined,
  ].filter((junk) => deliveryFeeForDistrict(resolveDistrict(junk)?.name) !== FREE)
  check('unknown or missing districts also have free delivery', chargedUnknown, [])
} finally {
  cleanup()
}

// ── report ────────────────────────────────────────────────────────────────────────

let failed = 0
for (const r of results) {
  if (r.ok) {
    console.log(`  ok    ${r.label}`)
  } else {
    failed += 1
    console.log(`  FAIL  ${r.label}`)
    console.log(`          expected ${JSON.stringify(r.expected)}`)
    console.log(`          actual   ${JSON.stringify(r.actual)}`)
  }
}

console.log(
  failed === 0
    ? `\n=== all ${results.length} district-resolver checks pass ===`
    : `\n=== ${failed} of ${results.length} district-resolver checks FAILED ===`,
)
process.exit(failed === 0 ? 0 : 1)
