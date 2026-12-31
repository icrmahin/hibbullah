# Hibbullah redesign implementation status

Branch: `feat/operations-and-reliability`

This is an implementation tracker, not a device-QA sign-off. Items are checked only where the code/configuration work is in place. Phase 7 remains pending for the final validation pass.

## Phase 1 — Brand identity and design foundation

- [x] Establish the signature-blue / porcelain-neutral direction.
- [x] Update light and dark color tokens.
- [x] Create and integrate the Hibbullah logo concept.
- [x] Add a full-bleed launcher icon asset; remove the white presentation canvas from the app icon artwork.
- [x] Use the shared logo component across customer, admin, and authentication surfaces.
- [x] Document typography, spacing, radii, surface, shadow, and icon rules.
- [x] Calculate all 27 contrast pairs against the current light and dark token values; both themes pass the listed thresholds.

Notes:
- Sora and Plus Jakarta Sans are already loaded at app startup.
- The Android launcher currently uses the full-bleed square icon asset. A separate adaptive foreground/monochrome asset has not been added.

## Phase 2 — Shared UI components

- [x] Buttons and press/disabled/loading states.
- [x] Inputs, search bars, and form-field hierarchy.
- [x] Cards and product containers.
- [x] Badges and semantic status indicators.
- [x] Shared modal, dialog, and confirmation surfaces.
- [x] Shared headers and customer/admin navigation surfaces.
- [x] Shared loading, empty, and error states.

## Phase 3 — Customer application

- [x] Replace the home category rail with compact company discovery cards.
- [x] Add animated company-name and brand-name search fields with a direct all-medicines shortcut.
- [x] Apply shared product-list, search, and filter components.
- [x] Improve product cards with generic medicine names.
- [x] Improve product detail hierarchy with generic name, manufacturer, and description.
- [x] Apply the shared visual system to cart and checkout.
- [x] Add direct numeric quantity entry and a red stock-limit warning.
- [x] Enforce live stock limits in cart add/update service calls.
- [x] Apply the shared visual system to order history and tracking.
- [x] Apply the shared visual system and logo treatment to account/profile screens.

Notes:
- Existing cart, checkout, order, and account layouts were retained where their hierarchy was already clear; shared styling and controls now follow the new system.

## Phase 4 — Admin application

- [x] Apply the new palette and geometry to the dashboard.
- [x] Apply shared status, action, and card components to order management.
- [x] Refresh product-management card interactions.
- [x] Apply the shared system to inventory and expiry screens.
- [x] Apply the shared system to customer-management screens.
- [x] Apply the shared system to reports and financial screens.
- [x] Apply shared logo and navigation treatment.

Notes:
- Existing operational information density was preserved; admin workflows were not simplified at the expense of useful data.

## Phase 5 — Motion and interactions

- [x] Add restrained native stack screen transitions.
- [x] Centralize Reanimated spring, timing, and compression presets.
- [x] Add press feedback to buttons, category/product cards, order cards, admin product cards, cart removal, and quantity controls.
- [x] Retain native modal fade transitions.
- [x] Add a low-cost product skeleton using one shared UI-thread opacity animation.
- [x] Add reduced-motion-aware transitions for loading, empty, and error states.
- [x] Animate the home search expansion with a short Reanimated layout transition.
- [x] Respect reduced-motion preferences in animated press feedback and carousel autoplay.

## Phase 6 — Performance optimization

- [x] Retain Expo Image disk/memory caching and recycling keys.
- [x] Retain FlashList virtualization for large product/order lists.
- [x] Keep press and skeleton animations on the Reanimated UI thread.
- [x] Keep the Android arm64-only build configuration.
- [x] Enable Android release resource shrinking through the Expo config plugin.
- [x] Tighten shared spacing and control dimensions across customer and admin surfaces.
- [x] Convert invoice, customer statement, and financial report templates to monochrome, low-ink layouts.
- [ ] Audit/remove unused dependencies and assets.
- [ ] Measure memory and frame performance on low-end Android hardware.

## Phase 7 — Final quality assurance

All items below remain pending until the final validation pass:

- [ ] Verify every customer workflow.
- [ ] Verify every admin workflow.
- [ ] Test light and dark themes on device.
- [ ] Check small-screen layouts.
- [ ] Re-test pricing and discount calculations.
- [ ] Re-test PDF consistency.
- [ ] Run TypeScript, lint, and relevant automated tests.
- [ ] Generate and install an Android build; verify launcher icon and native configuration.
- [ ] Check memory usage and animation smoothness on a lower-end Android device.

## Validation record

- Contrast calculation: 27/27 pairs pass in light mode and 27/27 in dark mode.
- Repository typecheck, lint, automated tests, Gradle build, and physical-device tests have not been run in this environment.
- No production Supabase schema or migration was changed in this pass. Client-side cart operations now reject quantities above the latest product stock value.

## Security remediation — in progress

- [x] Remove client-side email allowlist fallback for administrator access; server RPC failures now fail closed.
- [x] Require a verified Supabase Auth email before database administrator authorization, profile promotion, and admin JWT claims.
- [x] Synchronize profile role after email confirmation and demote unverified allowlisted accounts.
- [x] Use canonical `is_admin()` authorization in the Cloudinary deletion Edge Function instead of trusting `profiles.role`.
- [x] Harden local Supabase Auth defaults: email confirmation, 12-character passwords, stronger password composition, and secure password changes.
- [x] Mirror the verified-admin migration in the hosted bootstrap SQL.
- [x] Add `npm run verify:auth-hardening` regression checks.
- [ ] Apply and verify the new migration against hosted Supabase; this has not been executed from this repository change.
- [ ] Enable the matching email-confirmation, password, and secure-password-change settings in the hosted Supabase dashboard.
- [ ] Replace email allowlisting with immutable Auth user UUIDs and enforce administrator MFA.
- [ ] Move native Supabase session persistence from AsyncStorage to Expo SecureStore.
- [ ] Replace unsigned Cloudinary uploads with authenticated, short-lived signed uploads.
- [ ] Add GitHub secret scanning, push protection, dependency alerts, CodeQL, and protected branch checks.

Audit clarification:
- The values in the tracked environment/config files were identified by the project owner as dummy values retained for sync. They are not being treated as confirmed leaked production credentials, and no credential rotation is being requested on that basis.
- The public repository is intentionally remaining public during implementation so repository access continues to work. Make it private after the work is complete if that is the owner's preferred operating model.
- Static checks have been added but have not yet been executed in a local checkout. Hosted Auth settings and production database state remain unverified.

## Security implementation — code complete, deployment pending

- [x] Native Supabase sessions use Expo SecureStore (Android Keystore / iOS Keychain).
- [x] One-time migration preserves existing sessions stored in AsyncStorage.
- [x] Administrator allowlist migrated to immutable `auth.users.id` UUID membership; current owner accounts are seeded from the legacy email predicate.
- [x] Added one-time verified-email invitations so a known owner who has not created an Auth account can claim their UUID entry after confirming ownership; authorization is UUID-based after claim.
- [x] Administrator database authorization requires confirmed email, UUID membership, and JWT assurance level `aal2`.
- [x] Supabase TOTP enrollment/verification enabled in local config, with an in-app administrator enrollment/challenge screen.
- [x] Administrator JWT claims are issued only at `aal2`.
- [x] Cloudinary uploads use authenticated, server-signed SHA-1 upload parameters; product uploads require AAL2 administrator authorization.
- [x] Signed Cloudinary uploads set `overwrite=false` to reduce replay risk.
- [x] Cloudinary deletion uses the same AAL2 server-side admin authorization.
- [x] Removed client-side administrator email allowlists and unsigned upload preset configuration.
- [x] Replaced the old Cloudinary verifier that contained embedded API credentials with a signed-upload verifier that reads credentials from environment variables / Edge Function secrets.
- [x] Added CodeQL, Gitleaks, npm audit, dependency review, and weekly Dependabot workflows.
- [x] First CI dependency scan completed installation successfully and found 13 advisories (4 high, 9 moderate); the workflow now applies non-breaking `npm audit fix` updates and commits lockfile-only changes on this feature branch before rechecking. Breaking Expo upgrades are not forced.
- [x] Updated administrator integration helpers to grant disposable test users by UUID and establish AAL2 test sessions.
- [ ] Deploy the new `create-cloudinary-upload-signature` Edge Function and updated `delete-cloudinary-asset` function.
- [ ] Apply `20261230010000_require_verified_admin_email.sql` to hosted Supabase.
- [ ] Confirm hosted Auth email verification and TOTP enrollment/verification settings.
- [ ] Verify owner UUIDs were seeded correctly before enabling the AAL2 gate.
- [ ] Run the full hosted integration suite after deployment and confirm all existing owner accounts can complete MFA.

Do not treat hosted security as active until the migration and both Edge Functions are deployed. The repository changes alone do not change the hosted database or Edge Function runtime.
