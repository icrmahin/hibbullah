// Sora gives the brand a bold, contemporary voice; Plus Jakarta Sans keeps dense UI readable.
export const fontFamily = {
  soraRegular: "Sora_400Regular",
  soraMedium: "Sora_500Medium",
  soraSemiBold: "Sora_600SemiBold",
  soraBold: "Sora_700Bold",
  pjsRegular: "PlusJakartaSans_400Regular",
  pjsMedium: "PlusJakartaSans_500Medium",
  pjsSemiBold: "PlusJakartaSans_600SemiBold",
  pjsBold: "PlusJakartaSans_700Bold",
  regular: "PlusJakartaSans_400Regular",
  medium: "PlusJakartaSans_500Medium",
  semiBold: "PlusJakartaSans_600SemiBold",
  bold: "PlusJakartaSans_700Bold",
} as const;

export const fontSize = {
  largeTitle: 38,
  title1: 32,
  title2: 26,
  title3: 22,
  body: 16,
  callout: 16,
  bodySmall: 14,
  subhead: 15,
  footnote: 13,
  caption: 12,
  micro: 11,
  tiny: 10,
} as const;

export const lineHeight = {
  tight: 1.16,
  normal: 1.42,
  relaxed: 1.62,
} as const;

export const letterSpacing = {
  tight: -0.6,
  normal: 0,
  wide: 0.4,
  wider: 0.8,
  widest: 1.2,
} as const;

export const typography = {
  fontFamily,
  largeTitle: fontSize.largeTitle,
  title1: fontSize.title1,
  title2: fontSize.title2,
  title3: fontSize.title3,
  headline: fontSize.body,
  body: fontSize.body,
  bodySmall: fontSize.bodySmall,
  callout: fontSize.callout,
  subhead: fontSize.subhead,
  footnote: fontSize.footnote,
  caption1: fontSize.caption,
  caption2: fontSize.micro,
  tiny: fontSize.tiny,
  title: fontSize.largeTitle,
  h1: fontSize.title1,
  h2: fontSize.title2,
  h3: fontSize.title3,
  caption: fontSize.caption,
  label: fontSize.micro,
  lineHeight,
  letterSpacing,
} as const;

export default typography;
