// Hibbullah dark theme — deep ink-blue surfaces with bright cobalt controls.
export const darkBrand = {
  primary: "#5278F2",
  primaryDark: "#4168E8",
  primaryLight: "#7895FF",
  primarySoft: "#202F59",
  primaryMuted: "#2A3D70",
  accent: "#AFC1FF",
  sage: "#AFC1FF",
  sageLight: "#C4D1FF",
  sageSoft: "#202F59",
  gold: "#D5F35B",
  goldDark: "#B9D83C",
  goldSoft: "#303A1D",
  signal: "#FF8A70",
  signalSoft: "#3A262A",
  highlight: "#D5F35B",
  hero: "#111D3C",
} as const;

export const darkText = {
  primary: "#F4F6FF",
  secondary: "#C0C9E0",
  muted: "#A1AECF",
  inverse: "#FFFFFF",
  link: "#AFC1FF",
  onHighlight: "#14234B",
} as const;

export const darkBorder = {
  DEFAULT: "#344365",
  light: "#293858",
  soft: "#202F4B",
  focus: "#8EA7FF",
  error: "#F26A67",
} as const;

export const darkSurface = {
  background: "#0D1428",
  DEFAULT: "#151F38",
  overlay: "rgba(4, 9, 22, 0.82)",
  disabled: "#26314B",
} as const;

export const darkStatus = {
  success: { DEFAULT: "#64C995", light: "#78D8A5", soft: "#172D2A", border: "#285044" },
  warning: { DEFAULT: "#E6BE68", light: "#F0CE83", soft: "#302919", border: "#504126" },
  danger: { DEFAULT: "#FF827A", light: "#FF9A92", soft: "#382326", border: "#63343A" },
  info: { DEFAULT: "#82B4FF", light: "#9AC4FF", soft: "#1B2A45", border: "#30496F" },
} as const;

export const darkUtil = {
  black: "#0D1428",
  white: "#FFFFFF",
  hairline: "#202F4B",
  shadow: "rgba(0, 0, 0, 0.45)",
  glow: "rgba(82, 120, 242, 0.22)",
  glowStrong: "rgba(82, 120, 242, 0.34)",
  ripple: {
    primary: "rgba(175, 193, 255, 0.12)",
    primaryDark: "rgba(175, 193, 255, 0.18)",
    onPrimary: "rgba(255, 255, 255, 0.22)",
    danger: "rgba(255, 130, 122, 0.14)",
    neutral: "rgba(244, 246, 255, 0.07)",
  },
} as const;

export const darkColors = {
  ...darkBrand,
  text: darkText.primary,
  textSecondary: darkText.secondary,
  textMuted: darkText.muted,
  textInverse: darkText.inverse,
  textOnHighlight: darkText.onHighlight,
  statusInk: "#10172A",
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
