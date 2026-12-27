// Hibbullah light theme — porcelain-neutral surfaces with an accessible signature blue.
export const brand = {
  primary: "#2169D8",
  primaryDark: "#1F65D1",
  primaryLight: "#6EA5FF",
  primarySoft: "#E8F1FF",
  primaryMuted: "#EEF3FA",
  accent: "#2169D8",
  sage: "#8A929F",
  sageLight: "#DCE1E8",
  sageSoft: "#EEF1F5",
  gold: "#A47A35",
  goldDark: "#76551F",
  goldSoft: "#F6EEDC",
  signal: "#2169D8",
  signalSoft: "#E8F1FF",
  highlight: "#6EA5FF",
  hero: "#172B49",
  heroText: "#FFFFFF",
} as const;

export const text = {
  primary: "#171B24",
  secondary: "#586171",
  muted: "#5F6875",
  inverse: "#FFFFFF",
  link: "#2169D8",
  onHighlight: "#102A50",
} as const;

export const border = {
  DEFAULT: "#D8DDE5",
  light: "#E5E9EF",
  soft: "#EDF0F4",
  focus: "#2169D8",
  error: "#B3261E",
} as const;

export const surface = {
  background: "#F5F6F8",
  DEFAULT: "#FFFFFF",
  overlay: "rgba(23, 27, 36, 0.46)",
  disabled: "#ECEFF3",
} as const;

export const status = {
  success: { DEFAULT: "#28734A", light: "#438A61", soft: "#E4F2E9", border: "#C4E2CF" },
  warning: { DEFAULT: "#8A6122", light: "#A87932", soft: "#FFF4DF", border: "#F0DDB8" },
  danger: { DEFAULT: "#B3261E", light: "#DC3545", soft: "#FBE4E2", border: "#F0C4C0" },
  info: { DEFAULT: "#2169D8", light: "#4388E8", soft: "#E8F1FF", border: "#C9DCFA" },
} as const;

export const util = {
  black: "#11151D",
  white: "#FFFFFF",
  hairline: "#E5E9EF",
  shadow: "rgba(23, 27, 36, 0.06)",
  glow: "rgba(33, 105, 216, 0.08)",
  glowStrong: "rgba(33, 105, 216, 0.14)",
  ripple: {
    primary: "rgba(33, 105, 216, 0.08)",
    primaryDark: "rgba(33, 105, 216, 0.12)",
    onPrimary: "rgba(255, 255, 255, 0.22)",
    danger: "rgba(179, 38, 30, 0.08)",
    neutral: "rgba(23, 27, 36, 0.05)",
  },
} as const;

export const colors = {
  ...brand,
  text: text.primary,
  textSecondary: text.secondary,
  textMuted: text.muted,
  textInverse: text.inverse,
  textOnHighlight: text.onHighlight,
  statusInk: "#FFFFFF",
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
