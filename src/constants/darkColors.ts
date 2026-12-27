// Hibbullah dark theme — neutral charcoal surfaces with restrained sage accents.
export const darkBrand = {
  primary: "#A7C4AC", primaryDark: "#8AAB8F", primaryLight: "#D3E8D6",
  primarySoft: "#35463A", primaryMuted: "#2E3931", accent: "#A7C4AC",
  sage: "#8AAB8F", sageLight: "#D3E8D6", sageSoft: "#29372D",
  gold: "#D3E8D6", goldDark: "#A7C4AC", goldSoft: "#353126",
  signal: "#A7C4AC", signalSoft: "#29372D", highlight: "#A7C4AC",
  hero: "#202A23", heroText: "#F1F4F0",
} as const;
export const darkText = {
  primary: "#F1F4F0", secondary: "#C7D0C8", muted: "#9AA69C",
  inverse: "#1B211C", link: "#C5DEC9", onHighlight: "#1B211C",
} as const;
export const darkBorder = {
  DEFAULT: "#3B473E", light: "#344037", soft: "#2E3931",
  focus: "#8AAB8F", error: "#F28A84",
} as const;
export const darkSurface = {
  background: "#171C18", DEFAULT: "#222923",
  overlay: "rgba(10, 14, 11, 0.78)", disabled: "#303831",
} as const;
export const darkStatus = {
  success: { DEFAULT: "#A7C4AC", light: "#BBD5BF", soft: "#293B2E", border: "#435A48" },
  warning: { DEFAULT: "#E0C17D", light: "#E8D19C", soft: "#393326", border: "#574B35" },
  danger: { DEFAULT: "#F18B84", light: "#F5A39D", soft: "#3B2928", border: "#5B3937" },
  info: { DEFAULT: "#C5D7C8", light: "#DCE8DE", soft: "#29352D", border: "#414F44" },
} as const;
export const darkUtil = {
  black: "#111511", white: "#F1F4F0", hairline: "#344037",
  shadow: "rgba(0, 0, 0, 0.42)", glow: "rgba(138, 171, 143, 0.14)",
  glowStrong: "rgba(138, 171, 143, 0.22)",
  ripple: {
    primary: "rgba(167, 196, 172, 0.12)", primaryDark: "rgba(167, 196, 172, 0.18)",
    onPrimary: "rgba(27, 33, 28, 0.20)", danger: "rgba(241, 139, 132, 0.14)",
    neutral: "rgba(241, 244, 240, 0.07)",
  },
} as const;
export const darkColors = {
  ...darkBrand, text: darkText.primary, textSecondary: darkText.secondary,
  textMuted: darkText.muted, textInverse: darkText.inverse, textOnHighlight: darkText.onHighlight,
  statusInk: "#1B211C", border: darkBorder.DEFAULT, borderLight: darkBorder.light,
  borderSoft: darkBorder.soft, borderFocus: darkBorder.focus, borderError: darkBorder.error,
  background: darkSurface.background, backgroundAlt: darkSurface.DEFAULT, overlay: darkSurface.overlay,
  success: darkStatus.success.DEFAULT, successLight: darkStatus.success.light,
  successSoft: darkStatus.success.soft, successBorder: darkStatus.success.border,
  warning: darkStatus.warning.DEFAULT, warningLight: darkStatus.warning.light,
  warningSoft: darkStatus.warning.soft, warningBorder: darkStatus.warning.border,
  danger: darkStatus.danger.DEFAULT, dangerLight: darkStatus.danger.light,
  dangerSoft: darkStatus.danger.soft, dangerBorder: darkStatus.danger.border,
  info: darkStatus.info.DEFAULT, infoLight: darkStatus.info.light, infoSoft: darkStatus.info.soft,
  infoBorder: darkStatus.info.border, greenSoft: darkStatus.success.soft,
  amberSoft: darkStatus.warning.soft, redSoft: darkStatus.danger.soft, blueSoft: darkStatus.info.soft,
  ...darkUtil,
} as const;
