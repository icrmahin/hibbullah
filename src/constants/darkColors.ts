// Hibbullah dark theme — deep charcoal surfaces with sage-green controls.
export const darkBrand = {
  primary: "#8AAB8F", primaryDark: "#8AAB8F", primaryLight: "#D3E8D6",
  primarySoft: "#D3E8D6", primaryMuted: "#7C827C", accent: "#8AAB8F",
  sage: "#8AAB8F", sageLight: "#D3E8D6", sageSoft: "#242E25",
  gold: "#D3E8D6", goldDark: "#8AAB8F", goldSoft: "#242E25",
  signal: "#8AAB8F", signalSoft: "#242E25", highlight: "#8AAB8F", hero: "#21222D", heroText: "#F5F7F3",
} as const;
export const darkText = {
  primary: "#F5F7F3", secondary: "#D3E8D6", muted: "#8AAB8F",
  inverse: "#242E25", link: "#D3E8D6", onHighlight: "#242E25",
} as const;
export const darkBorder = {
  DEFAULT: "#3B463D", light: "#354036", soft: "#303A32",
  focus: "#8AAB8F", error: "#F26A67",
} as const;
export const darkSurface = {
  background: "#21222D", DEFAULT: "#242E25",
  overlay: "rgba(33, 34, 45, 0.76)", disabled: "#30343A",
} as const;
export const darkStatus = {
  success: { DEFAULT: "#8AAB8F", light: "#A7C4AC", soft: "#242E25", border: "#465A49" },
  warning: { DEFAULT: "#D7B878", light: "#E0C88A", soft: "#353126", border: "#514832" },
  danger: { DEFAULT: "#EF7772", light: "#F28C87", soft: "#382526", border: "#5A3435" },
  info: { DEFAULT: "#D3E8D6", light: "#E0EFE2", soft: "#242E25", border: "#465A49" },
} as const;
export const darkUtil = {
  black: "#21222D", white: "#F5F7F3", hairline: "#354036",
  shadow: "rgba(0, 0, 0, 0.42)", glow: "rgba(138, 171, 143, 0.18)",
  glowStrong: "rgba(138, 171, 143, 0.28)",
  ripple: {
    primary: "rgba(138, 171, 143, 0.10)", primaryDark: "rgba(138, 171, 143, 0.16)",
    onPrimary: "rgba(36, 46, 37, 0.18)", danger: "rgba(239, 119, 114, 0.14)",
    neutral: "rgba(245, 247, 243, 0.07)",
  },
} as const;
export const darkColors = {
  ...darkBrand, text: darkText.primary, textSecondary: darkText.secondary,
  textMuted: darkText.muted, textInverse: darkText.inverse, textOnHighlight: darkText.onHighlight,
  statusInk: "#242E25", border: darkBorder.DEFAULT, borderLight: darkBorder.light,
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
