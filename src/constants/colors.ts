// Hibbullah — muted botanical green, deep charcoal and soft sage.
export const brand = {
  primary: "#242E25", primaryDark: "#242E25", primaryLight: "#8AAB8F",
  primarySoft: "#D3E8D6", primaryMuted: "#7C827C", accent: "#242E25",
  sage: "#8AAB8F", sageLight: "#D3E8D6", sageSoft: "#D3E8D6",
  gold: "#7C827C", goldDark: "#242E25", goldSoft: "#D3E8D6",
  signal: "#8AAB8F", signalSoft: "#D3E8D6", highlight: "#8AAB8F", hero: "#21222D", heroText: "#F7F8F5",
} as const;
export const text = {
  primary: "#242E25", secondary: "#4B554C", muted: "#7C827C",
  inverse: "#F7F8F5", link: "#242E25", onHighlight: "#242E25",
} as const;
export const border = {
  DEFAULT: "#C9D6CA", light: "#D7E2D8", soft: "#E3EAE3",
  focus: "#8AAB8F", error: "#B3261E",
} as const;
export const surface = {
  background: "#F5F7F3", DEFAULT: "#FFFFFF",
  overlay: "rgba(33, 34, 45, 0.45)", disabled: "#E4E8E2",
} as const;
export const status = {
  success: { DEFAULT: "#426B4A", light: "#5D8965", soft: "#D3E8D6", border: "#B8D0BC" },
  warning: { DEFAULT: "#826C40", light: "#A58B58", soft: "#F2EBDD", border: "#E4D9C2" },
  danger: { DEFAULT: "#B3261E", light: "#DC3545", soft: "#FBE4E2", border: "#F0C4C0" },
  info: { DEFAULT: "#59665B", light: "#7C827C", soft: "#E8EEE8", border: "#C9D6CA" },
} as const;
export const util = {
  black: "#21222D", white: "#F7F8F5", hairline: "#D7E2D8",
  shadow: "rgba(33, 34, 45, 0.06)", glow: "rgba(138, 171, 143, 0.10)",
  glowStrong: "rgba(138, 171, 143, 0.18)",
  ripple: {
    primary: "rgba(36, 46, 37, 0.08)", primaryDark: "rgba(36, 46, 37, 0.12)",
    onPrimary: "rgba(247, 248, 245, 0.22)", danger: "rgba(179, 38, 30, 0.08)",
    neutral: "rgba(33, 34, 45, 0.05)",
  },
} as const;
export const colors = {
  ...brand, text: text.primary, textSecondary: text.secondary, textMuted: text.muted,
  textInverse: text.inverse, textOnHighlight: text.onHighlight, statusInk: "#242E25",
  border: border.DEFAULT, borderLight: border.light, borderSoft: border.soft,
  borderFocus: border.focus, borderError: border.error, background: surface.background,
  backgroundAlt: surface.DEFAULT, overlay: surface.overlay,
  success: status.success.DEFAULT, successLight: status.success.light,
  successSoft: status.success.soft, successBorder: status.success.border,
  warning: status.warning.DEFAULT, warningLight: status.warning.light,
  warningSoft: status.warning.soft, warningBorder: status.warning.border,
  danger: status.danger.DEFAULT, dangerLight: status.danger.light,
  dangerSoft: status.danger.soft, dangerBorder: status.danger.border,
  info: status.info.DEFAULT, infoLight: status.info.light, infoSoft: status.info.soft,
  infoBorder: status.info.border, greenSoft: status.success.soft,
  amberSoft: status.warning.soft, redSoft: status.danger.soft, blueSoft: status.info.soft,
  ...util,
} as const;
export default colors;
