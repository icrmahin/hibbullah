// ─── Hibbullah brand palette: clinical precision, calm confidence ─────────────
// Atlantic teal carries the brand; cool paper surfaces keep the interface quiet.
// Status colours remain semantic and independent from the brand palette.
export const brand = {
  primary: "#0E6572",
  primaryDark: "#0E6572",
  primaryLight: "#0E6572",
  primarySoft: "#DDEEEF",
  primaryMuted: "#D4E7E8",
  accent: "#086C78",
  sage: "#086C78",
  sageLight: "#086C78",
  sageSoft: "#DDEEEF",
  gold: "#086C78",
  goldDark: "#086C78",
  goldSoft: "#DDEEEF",
} as const;

export const text = {
  primary: "#14252D",
  secondary: "#52646C",
  muted: "#5D7078",
  inverse: "#F7FBFC",
  link: "#086C78",
} as const;

export const border = {
  DEFAULT: "#BDCDD1",
  light: "#D1DEE1",
  soft: "#E1EAEC",
  focus: "#086C78",
  error: "#B3261E",
} as const;

export const surface = {
  background: "#F3F7F8",
  DEFAULT: "#FFFFFF",
  overlay: "rgba(12, 29, 36, 0.48)",
  disabled: "#DFE7E9",
} as const;

export const status = {
  success: { DEFAULT: "#1A6B4A", light: "#28A745", soft: "#E4F5EC", border: "#B8D4CE" },
  warning: { DEFAULT: "#826C40", light: "#B89A5A", soft: "#FAF3E4", border: "#E8DFC6" },
  danger: { DEFAULT: "#B3261E", light: "#DC3545", soft: "#FBE4E2", border: "#F0C4C0" },
  info: { DEFAULT: "#2D6E82", light: "#3498DB", soft: "#E4EFF4", border: "#C6DECB" },
} as const;

export const util = {
  black: "#14252D",
  white: "#F7FBFC",
  hairline: "#E1EAEC",
  shadow: "rgba(12, 29, 36, 0.08)",
  glow: "rgba(14, 101, 114, 0.10)",
  glowStrong: "rgba(14, 101, 114, 0.18)",
  ripple: {
    primary: "rgba(8, 108, 120, 0.08)",
    primaryDark: "rgba(8, 108, 120, 0.12)",
    onPrimary: "rgba(247, 251, 252, 0.22)",
    danger: "rgba(179, 38, 30, 0.08)",
    neutral: "rgba(20, 37, 45, 0.05)",
  },
} as const;

export const colors = {
  ...brand,
  text: text.primary,
  textSecondary: text.secondary,
  textMuted: text.muted,
  textInverse: text.inverse,
  statusInk: "#F7FBFC",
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
