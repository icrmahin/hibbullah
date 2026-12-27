// Hibbullah dark theme — ink-blue surfaces with clear, restrained blue accents.
export const darkBrand = {
  primary: "#8AB7FF", primaryDark: "#5C98F5", primaryLight: "#B9D3FF",
  primarySoft: "#1F3555", primaryMuted: "#29384C", accent: "#8AB7FF",
  sage: "#A0A9B7", sageLight: "#C5CCD6", sageSoft: "#2A3341",
  gold: "#E0BD7D", goldDark: "#C49A50", goldSoft: "#3B3325",
  signal: "#8AB7FF", signalSoft: "#1F3555", highlight: "#AFCBFF",
  hero: "#172B49", heroText: "#F7F9FC",
} as const;
export const darkText = {
  primary: "#F2F5FA", secondary: "#C2CAD6", muted: "#929EAE",
  inverse: "#111722", link: "#9FC4FF", onHighlight: "#10213B",
} as const;
export const darkBorder = {
  DEFAULT: "#354052", light: "#2D3747", soft: "#263142",
  focus: "#8AB7FF", error: "#F28A84",
} as const;
export const darkSurface = {
  background: "#111722", DEFAULT: "#1A2230",
  overlay: "rgba(5, 9, 16, 0.78)", disabled: "#293241",
} as const;
export const darkStatus = {
  success: { DEFAULT: "#8FD0A7", light: "#A7DDB9", soft: "#20382C", border: "#355844" },
  warning: { DEFAULT: "#E6C27E", light: "#EED39C", soft: "#3B3325", border: "#5A4B31" },
  danger: { DEFAULT: "#F18B84", light: "#F5A39D", soft: "#3B2928", border: "#5B3937" },
  info: { DEFAULT: "#9FC4FF", light: "#B8D3FF", soft: "#1F3555", border: "#344F75" },
} as const;
export const darkUtil = {
  black: "#090D14", white: "#F2F5FA", hairline: "#2D3747",
  shadow: "rgba(0, 0, 0, 0.38)", glow: "rgba(138, 183, 255, 0.12)",
  glowStrong: "rgba(138, 183, 255, 0.20)",
  ripple: {
    primary: "rgba(138, 183, 255, 0.12)", primaryDark: "rgba(138, 183, 255, 0.18)",
    onPrimary: "rgba(17, 23, 34, 0.20)", danger: "rgba(241, 139, 132, 0.14)",
    neutral: "rgba(242, 245, 250, 0.07)",
  },
} as const;
export const darkColors = {
  ...darkBrand, text: darkText.primary, textSecondary: darkText.secondary,
  textMuted: darkText.muted, textInverse: darkText.inverse, textOnHighlight: darkText.onHighlight,
  statusInk: "#111722", border: darkBorder.DEFAULT, borderLight: darkBorder.light,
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
