// ─── Dark theme: deep marine surfaces with luminous clinical teal ─────────────
export const darkBrand = {
  primary: "#0E6572",
  primaryDark: "#0E6572",
  primaryLight: "#0E6572",
  primarySoft: "#1A343D",
  primaryMuted: "#22434B",
  accent: "#70D4D8",
  sage: "#70D4D8",
  sageLight: "#70D4D8",
  sageSoft: "#1A343D",
  gold: "#70D4D8",
  goldDark: "#70D4D8",
  goldSoft: "#1A343D",
} as const;

export const darkText = {
  primary: "#F1F6F7",
  secondary: "#BAC8CD",
  muted: "#9EADB3",
  inverse: "#F7FBFC",
  link: "#70D4D8",
} as const;

export const darkBorder = {
  DEFAULT: "#29434C",
  light: "#203740",
  soft: "#1B3038",
  focus: "#70D4D8",
  error: "#F26A67",
} as const;

export const darkSurface = {
  background: "#0B1419",
  DEFAULT: "#14232A",
  overlay: "rgba(3, 12, 16, 0.78)",
  disabled: "#24343B",
} as const;

export const darkStatus = {
  success: { DEFAULT: "#4CAF80", light: "#66BB6A", soft: "#14231A", border: "#22402C" },
  warning: { DEFAULT: "#D7B878", light: "#E0C88A", soft: "#221D13", border: "#3D3524" },
  danger: { DEFAULT: "#EF5350", light: "#F26A67", soft: "#241A1A", border: "#452626" },
  info: { DEFAULT: "#5C9AC0", light: "#64B5F6", soft: "#151D24", border: "#243440" },
} as const;

export const darkUtil = {
  black: "#14252D",
  white: "#F7FBFC",
  hairline: "#1B3038",
  shadow: "rgba(0, 0, 0, 0.5)",
  glow: "rgba(14, 101, 114, 0.25)",
  glowStrong: "rgba(14, 101, 114, 0.38)",
  ripple: {
    primary: "rgba(112, 212, 216, 0.10)",
    primaryDark: "rgba(112, 212, 216, 0.16)",
    onPrimary: "rgba(247, 251, 252, 0.22)",
    danger: "rgba(239, 83, 80, 0.14)",
    neutral: "rgba(241, 246, 247, 0.07)",
  },
} as const;

export const darkColors = {
  ...darkBrand,
  text: darkText.primary,
  textSecondary: darkText.secondary,
  textMuted: darkText.muted,
  textInverse: darkText.inverse,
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
