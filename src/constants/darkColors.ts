// Hibbullah dark theme — charcoal surfaces, paper text and the same deep-green brand.
export const darkBrand = {
  primary: "#06402B",
  primaryDark: "#06402B",
  primaryLight: "#06402B",
  primarySoft: "#22201C",
  primaryMuted: "#2E2C28",
  accent: "#F5F5F5",
  sage: "#F5F5F5",
  sageLight: "#F5F5F5",
  sageSoft: "#22201C",
  gold: "#F5F5F5",
  goldDark: "#F5F5F5",
  goldSoft: "#22201C",
  signal: "#F5F5F5",
  signalSoft: "#22201C",
  highlight: "#06402B",
  hero: "#252724",
} as const;

export const darkText = {
  primary: "#F5F5F5",
  secondary: "#BCBBBA",
  muted: "#9E9D9B",
  inverse: "#F5F5F5",
  link: "#F5F5F5",
  onHighlight: "#F5F5F5",
} as const;

export const darkBorder = {
  DEFAULT: "#0A2F1F",
  light: "#0C2217",
  soft: "#0E1B12",
  focus: "#F5F5F5",
  error: "#F26A67",
} as const;

export const darkSurface = {
  background: "#0A0C0B",
  DEFAULT: "#131615",
  overlay: "rgba(16, 14, 9, 0.72)",
  disabled: "#232220",
} as const;

export const darkStatus = {
  success: { DEFAULT: "#4CAF80", light: "#66BB6A", soft: "#14231A", border: "#22402C" },
  warning: { DEFAULT: "#D7B878", light: "#E0C88A", soft: "#221D13", border: "#3D3524" },
  danger: { DEFAULT: "#EF5350", light: "#F26A67", soft: "#241A1A", border: "#452626" },
  info: { DEFAULT: "#9AB9A7", light: "#B3CEBC", soft: "#15251B", border: "#2D4A38" },
} as const;

export const darkUtil = {
  black: "#100E09",
  white: "#F5F5F5",
  hairline: "#0B271A",
  shadow: "rgba(0, 0, 0, 0.5)",
  glow: "rgba(6, 64, 43, 0.25)",
  glowStrong: "rgba(6, 64, 43, 0.38)",
  ripple: {
    primary: "rgba(245, 245, 245, 0.10)",
    primaryDark: "rgba(245, 245, 245, 0.16)",
    onPrimary: "rgba(245, 245, 245, 0.22)",
    danger: "rgba(239, 83, 80, 0.14)",
    neutral: "rgba(245, 245, 245, 0.07)",
  },
} as const;

export const darkColors = {
  ...darkBrand,
  text: darkText.primary,
  textSecondary: darkText.secondary,
  textMuted: darkText.muted,
  textInverse: darkText.inverse,
  textOnHighlight: darkText.onHighlight,
  statusInk: "#100E09",
  border: darkBorder.DEFAULT,
  borderLight: darkBorder.light,
  borderSoft: darkBorder.soft,
  borderFocus: darkBorder.focus,
  borderError: darkBorder.error,
  background: darkSurface.background,
  backgroundAlt: darkSurface.DEFAULT,
  overlay: darkSurface.overlay,
  success: darkStatus.success.DEFAULT,
  successLight: darkStatus.success.light,
  successSoft: darkStatus.success.soft,
  successBorder: darkStatus.success.border,
  warning: darkStatus.warning.DEFAULT,
  warningLight: darkStatus.warning.light,
  warningSoft: darkStatus.warning.soft,
  warningBorder: darkStatus.warning.border,
  danger: darkStatus.danger.DEFAULT,
  dangerLight: darkStatus.danger.light,
  dangerSoft: darkStatus.danger.soft,
  dangerBorder: darkStatus.danger.border,
  info: darkStatus.info.DEFAULT,
  infoLight: darkStatus.info.light,
  infoSoft: darkStatus.info.soft,
  infoBorder: darkStatus.info.border,
  greenSoft: darkStatus.success.soft,
  amberSoft: darkStatus.warning.soft,
  redSoft: darkStatus.danger.soft,
  blueSoft: darkStatus.info.soft,
  ...darkUtil,
} as const;
