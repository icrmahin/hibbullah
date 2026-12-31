# Hibbullah — Roadmap & Setup Status

> App identity: **Hibbullah** · Android package `com.hibbullah.app` · deep-link scheme `hibbullah://`
> Supabase project: `xkvjhvwrzfczymbgapip` (PostgreSQL 17) · Cloudinary: `eomwaokm` (server-signed uploads)
> Status: **security code implemented on `feat/operations-and-reliability`; hosted deployment pending** · last updated 2026-12-31

## ✅ Done

- [x] **Database schema applied to the new project** — all **20 migrations** pushed via Management API (HTTP 201 each), plus `supabase_migrations.schema_migrations` tracking rows (so a future `supabase db push` is a no-op).
- [x] **Verified tables live** (REST returns `200 []`): `profiles`, `categories`, `manufacturers`, `products`, `cart_items`, `orders`, `order_items`, `addresses`, `favorites`, `notifications`, `audit_entries`, `inventory_items`, `stock_adjustments`, `return_requests`, `delivery_cycles`, `delivery_cycle_items`. (No `product_images` table exists by design — images are Cloudinary URLs in `products`.)
- [x] **Local Auth policy hardened**: email confirmation, 12-character passwords, stronger password composition, secure password changes and TOTP are enabled in `supabase/config.toml`. Hosted Auth settings still need to be aligned.
- [x] **End-to-end backend test passed**: signup → instant session (no email confirm), `handle_new_user` trigger auto-created profile `role=customer`, `is_admin()` RPC works, public tables readable. Test user cleaned up afterwards.
- [x] **Legacy Cloudinary upload verified** before the signed-upload migration. The new signed path is implemented and awaits hosted deployment/live verification.
- [x] **App code clean**: `shadow*` → `boxShadow` migration (shadows.ts + 5 screens) — deprecation warning gone; cart/orders/products error handling shows real/friendly messages; console noise removed.
- [x] Full rebrand to Hibbullah (identity, deep links, logo). Admin authorization now uses UUID membership in `public.admin_allowlist`; verified one-time invitations are stored in private `public.admin_invites`.

### Profile, avatars, and a 4k-product catalog

Storage split: **every** product and profile *number and string* lives in Supabase; only image *bytes* live in Cloudinary. Uploads now request signed parameters from a Supabase Edge Function; the server derives the owner and folder, creates unique public IDs and disables overwrite. Superseded assets are deleted through the authenticated delete function.

- [x] **Phone is `+880` everywhere** — user and admin, stored canonically (`profiles_phone_format`) and displayed normalized. Pasting `+8801…`, `018…`, or `880…` all land as 10 editable digits behind a fixed `+880` prefix.
- [x] **One profile entry in Settings.** The name/email/avatar row opens the editor; the separate "Profile Details" row is gone, as are the two unreachable screens behind it.
- [x] **Real profile-picture upload** for user and admin, with the admin sidebar showing the uploaded picture rather than a typed initial.
- [x] **"Password & Security" is a real screen** — change password (current password verified) and "email me a reset link". It used to open the profile editor.
- [x] **Search is server-side and instant** on every surface: home overlay, search, products tab, category, manufacturer, admin catalog. One ranked Postgres RPC per term, 250 ms debounce, in-flight aborts, exact match totals. The home overlay used to filter only the 20 rows already on screen, so it could not match a 4,000-product catalog at all.
- [x] **Built for 4k+ products.** No screen maps over the catalog: every list is a FlashList with an explicit `drawDistance`, images mount lazily, browse pages by keyset cursor and search by offset, and a burst of realtime events coalesces into one refetch.
- [x] **Both product write-path bugs fixed** — create is one transaction (a failed inventory insert no longer leaves a product with stock 0), and edit is a partial update, so it no longer silently nulls `cost_price` / `original_price` / `discount_percent`.
- [x] Only the non-secret Cloudinary cloud name is exposed to the app build. API key/secret remain server-side in Supabase Edge Function secrets.

## 🔒 Security implementation

- Native Supabase sessions use Expo SecureStore (Android Keystore / iOS Keychain); existing AsyncStorage sessions migrate on first read.
- Admin authorization requires a confirmed email, immutable Auth UUID membership and AAL2 TOTP.
- Known owners who have not registered can claim one-time invitations after email verification.
- Product uploads require AAL2 admin access; avatar uploads are scoped to the signed-in user. All uploads are server-signed with overwrite disabled.
- Audit-log deletion and legacy delivery-cycle/audit policies now use the same AAL2 admin predicate.
- Added CodeQL, Gitleaks, dependency review, npm audit and Dependabot automation.
- The owner confirmed tracked environment placeholders were dummy values retained for sync. No production credential leak is confirmed from that clarification.

## 👉 Remaining deployment and verification steps

- [ ] Apply `20261230010000_require_verified_admin_email.sql` to hosted Supabase.
- [ ] Enable hosted email confirmation and TOTP enrollment/verification; confirm the three owner invitations are present.
- [ ] Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` as Supabase Edge Function secrets.
- [ ] Deploy `create-cloudinary-upload-signature` and the updated `delete-cloudinary-asset` Edge Functions.
- [ ] Run `npm run verify:auth-hardening`, `npm run verify:sql-sync`, `npm run verify:allowlist`, `npm run verify:edge`, and `npm run verify:avatar-flow` against the hosted project.
- [ ] Resolve remaining npm audit advisories without forcing breaking Expo upgrades.
- [ ] Add the first category/product, place a customer test order, and verify the admin workflow after completing TOTP.
- [ ] Seed ~4,000 products and confirm the catalog still scrolls and searches smoothly.
