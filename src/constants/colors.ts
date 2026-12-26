// Hibbullah — bold modern healthcare identity.
// Cobalt signals clinical confidence; coral adds human energy; citrus is reserved for emphasis.
export const brand = {
  primary: "#2855E8",
  primaryDark: "#2148D0",
  primaryLight: "#5278F2",
  primarySoft: "#E8EEFF",
  primaryMuted: "#D5DFFF",
  accent: "#244BD0",
  sage: "#244BD0",
  sageLight: "#5278F2",
  sageSoft: "#E8EEFF",
  gold: "#D5F35B",
  goldDark: "#B9D83C",
  goldSoft: "#F1F8D7",
  signal: "#F26C4F",
  signalSoft: "#FFF0EC",
  highlight: "#D5F35B",
  hero: "#14234B",
} as const;

export const text = {
  primary: "#111B35",
  secondary: "#4D5B78",
  muted: "#65718A",
  inverse: "#FFFFFF",
  link: "#244BD0",
  onHighlight: "#14234B",
} as const;

export const border = {
  DEFAULT: "#C9D3E6",
  light: "#DCE3F0",
  soft: "#E8EDF6",
  focus: "#2855E8",
  error: "#B3261E",
} as const;

export const surface = {
  background: "#F4F6FC",
  DEFAULT: "#FFFFFF",
  overlay: "rgba(10, 20, 42, 0.56)",
  disabled: "#E2E7F0",
} as const;

export const status = {
  success: { DEFAULT: "#19734D", light: "#28A56D", soft: "#E5F5ED", border: "#B9E0CD" },
  warning: { DEFAULT: "#8A641D", light: "#C18B2B", soft: "#FFF5DF", border: "#F0DCA9" },
  danger: { DEFAULT: "#B3261E", light: "#DC4B45", soft: "#FBE9E7", border: "#F0C4C0" },
  info: { DEFAULT: "#2855A8", light: "#4385D6", soft: "#E8F1FF", border: "#C8D9F5" },
} as const;

export const util = {
  black: "#111B35",
  white: "#FFFFFF",
  hairline: "#E8EDF6",
  shadow: "rgba(17, 27, 53, 0.10)",
  glow: "rgba(40, 85, 232, 0.12)",
  glowStrong: "rgba(40, 85, 232, 0.20)",
  ripple: {
    primary: "rgba(40, 85, 232, 0.10)",
    primaryDark: "rgba(40, 85, 232, 0.16)",
    onPrimary: "rgba(255, 255, 255, 0.22)",
    danger: "rgba(179, 38, 30, 0.08)",
    neutral: "rgba(17, 27, 53, 0.06)",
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
