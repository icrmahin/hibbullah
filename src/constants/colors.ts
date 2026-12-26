// Hibbullah — pharmacy-first identity: deep medicinal green, charcoal and warm paper.
export const brand = {
  primary: "#06402B",
  primaryDark: "#06402B",
  primaryLight: "#06402B",
  primarySoft: "#E2E7E5",
  primaryMuted: "#D4DCD9",
  accent: "#06402B",
  sage: "#06402B",
  sageLight: "#06402B",
  sageSoft: "#E2E7E5",
  gold: "#06402B",
  goldDark: "#06402B",
  goldSoft: "#E2E7E5",
  signal: "#06402B",
  signalSoft: "#E2E7E5",
  highlight: "#06402B",
  hero: "#333333",
} as const;

export const text = {
  primary: "#100E09",
  secondary: "#4C4A46",
  muted: "#676663",
  inverse: "#F5F5F5",
  link: "#06402B",
  onHighlight: "#F5F5F5",
} as const;

export const border = {
  DEFAULT: "#A9BBB4",
  light: "#CAD4D1",
  soft: "#D8DFDD",
  focus: "#06402B",
  error: "#B3261E",
} as const;

export const surface = {
  background: "#F6F7F4",
  DEFAULT: "#FFFFFF",
  overlay: "rgba(16, 14, 9, 0.45)",
  disabled: "#DEDEDD",
} as const;

export const status = {
  success: { DEFAULT: "#1A6B4A", light: "#28A745", soft: "#E4F5EC", border: "#B8D4CE" },
  warning: { DEFAULT: "#826C40", light: "#B89A5A", soft: "#FAF3E4", border: "#E8DFC6" },
  danger: { DEFAULT: "#B3261E", light: "#DC3545", soft: "#FBE4E2", border: "#F0C4C0" },
  info: { DEFAULT: "#355C4A", light: "#527B65", soft: "#E8F0EB", border: "#C6D5CB" },
} as const;

export const util = {
  black: "#100E09",
  white: "#F5F5F5",
  hairline: "#D8DFDD",
  shadow: "rgba(0, 0, 0, 0.06)",
  glow: "rgba(6, 64, 43, 0.10)",
  glowStrong: "rgba(6, 64, 43, 0.18)",
  ripple: {
    primary: "rgba(6, 64, 43, 0.08)",
    primaryDark: "rgba(6, 64, 43, 0.12)",
    onPrimary: "rgba(245, 245, 245, 0.22)",
    danger: "rgba(179, 38, 30, 0.08)",
    neutral: "rgba(16, 14, 9, 0.05)",
  },
} as const;

export const colors = {
  ...brand,
  text: text.primary,
  textSecondary: text.secondary,
  textMuted: text.muted,
  textInverse: text.inverse,
  textOnHighlight: text.onHighlight,
  statusInk: "#F5F5F5",
  border: border.DEFAULT,
  borderLight: border.light,
  borderSoft: border.soft,
  borderFocus: border.focus,
  borderError: border.error,
  background: surface.background,
  backgroundAlt: surface.DEFAULT,
  overlay: surface.overlay,
  success: status.success.DEFAULT,
  successLight: status.success.light,
  successSoft: status.success.soft,
  successBorder: status.success.border,
  warning: status.warning.DEFAULT,
  warningLight: status.warning.light,
  warningSoft: status.warning.soft,
  warningBorder: status.warning.border,
  danger: status.danger.DEFAULT,
  dangerLight: status.danger.light,
  dangerSoft: status.danger.soft,
  dangerBorder: status.danger.border,
  info: status.info.DEFAULT,
  infoLight: status.info.light,
  infoSoft: status.info.soft,
  infoBorder: status.info.border,
  greenSoft: status.success.soft,
  amberSoft: status.warning.soft,
  redSoft: status.danger.soft,
  blueSoft: status.info.soft,
  ...util,
} as const;

export default colors;
