# Hibbullah design system

The design system is the single visual contract for customer and admin experiences. Components and screens use these tokens; individual screens must not invent their own palette, type scale, spacing rhythm, or control geometry.

## Brand direction

**Minimal premium commerce:** bright neutral surfaces, confident signature blue, graphite typography, restrained depth, and clear information hierarchy. The visual reference is modern commerce, adapted for a pharmaceutical platform.

- Personality: trustworthy, precise, calm, contemporary.
- Blue is the brand/action accent, not a wallpaper.
- White and cloud-grey surfaces carry most of the interface.
- Semantic colors are reserved for operational states.
- No decorative gradients, glassmorphism, or heavy shadows.

## Color tokens

Light mode:
- Signature blue: `#2169D8`; pressed/strong blue: `#1F65D1`.
- Primary soft fill: `#E8F1FF`; muted accent fill: `#EEF3FA`.
- Page: `#F5F6F8`; cards and controls: `#FFFFFF`.
- Main text: `#171B24`; secondary: `#586171`; muted: `#5F6875`.
- Borders: `#D8DDE5`, `#E5E9EF`, `#EDF0F4`.

Dark mode is a deliberate palette, not an inverted light theme:
- Page: `#111722`; surfaces: `#1A2230`.
- Main text: `#F2F5FA`; secondary: `#C2CAD6`; muted: `#929EAE`.
- Signature accent: `#8AB7FF`; soft accent fill: `#1F3555`.
- Borders: `#354052`, `#2D3747`, `#263142`.

Success, warning, danger, and info must use their semantic tokens. Never use brand blue to communicate success or danger. Text on filled status colors uses `statusInk`; status labels on soft fills use the matching status foreground.

## Typography

- Display and section headings: Sora.
- Product, form, body, and operational information: Plus Jakarta Sans.
- Use `fontFamily`, `fontSize`, and `lineHeight` from `src/constants/typography.ts`.
- Never rely on implicit system fonts or add one-off font sizes without a documented role.
- Body copy should remain comfortably readable; metadata is secondary, never low-contrast.
- Use sentence case for headings and labels. Reserve uppercase for compact status labels only.

## Layout and geometry

- Base spacing grid: 4px; use named values from `src/constants/spacing.ts`.
- Default page gutter: 16px; section separation: 20–24px; grouped control gap: 8–12px.
- Corner radii use `radius` tokens from `src/constants/sizes.ts`; avoid arbitrary numeric radii.
- Standard interactive hit target: at least 44×44px.
- Inputs and buttons align to shared control-height tokens.
- Cards use one surface level at a time. Avoid nested cards and unnecessary borders.
- Use subtle elevation sparingly; never rely on shadow alone to separate content.

## Icons

- Use the shared `Icon` component and Material Icons.
- Keep stroke/visual weight consistent; standard sizes are 18–20px, with 14–16px for compact metadata.
- Give icon-only actions a minimum 44×44px touch target and an accessibility label.
- Do not mix emoji or decorative icon packs into operational controls.

## Shared components

Use the common components before writing screen-local controls:
- Actions: `Button`, `IconButton`, `AnimatedPressable`.
- Inputs: `Input`, `SearchBar`, `Select`, `SearchableSelect`, `PhoneInput`.
- Surfaces: `Card`, `Section`, `Screen`, `ScreenHeader`.
- Feedback: `Badge`, `StatusBadge`, `Alert`, `StateView`, `EmptyState`, `LoadingState`, `ErrorState`.
- Overlays: `Dialog`, `Modal`, `ConfirmDialog`.

Shared components own visual states, accessibility semantics, focus, disabled behavior, and press feedback. Screens own business data and composition.

## Motion

- Use the existing React Native Reanimated setup; do not add Framer Motion.
- Prefer opacity and transform animations over continuous layout changes.
- Keep touch feedback immediate and restrained; typical transitions are 120–220ms.
- Respect reduced-motion settings. Avoid animating large lists or many off-screen elements.
- Animation must not delay navigation, input, or business actions.

## Accessibility and quality

- Body text and meaningful labels: WCAG AA contrast (4.5:1); large text and non-text controls: at least 3:1 where applicable.
- Focus indicators must remain visible in both themes.
- Do not communicate status by color alone; pair color with text or an icon.
- Test light and dark palettes independently.
- Keep keyboard, screen-reader, and touch behavior intact.

## Engineering constraints

- Preserve Supabase contracts, authentication, permissions, pricing calculations, inventory rules, routing, and PDF data.
- Keep design tokens centralized in `src/constants`.
- Avoid introducing new dependencies when an existing shared component or Reanimated utility covers the need.
- Run typecheck, lint, contrast verification, and focused tests before declaring a phase complete.
- Do not mark device testing complete until a real device build has been checked.
