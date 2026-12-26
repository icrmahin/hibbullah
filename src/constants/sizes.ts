// Hibbullah geometry — expressive, confident corner hierarchy.
export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  pill: 999,
} as const;

export const borderWidth = {
  thin: 1,
  medium: 2,
  thick: 3,
} as const;

export const layout = {
  touch: 44,
  buttonHeight: 48,
  controlHeightSmall: 38,
  controlHeight: 46,
  controlHeightLarge: 54,
  inputHeight: 48,
  headerHeight: 48,
  backButton: 40,
  iconButtonSize: 40,
  iconButtonSizeSmall: 32,
  icon: 18,
  avatar: 40,
  productImage: 120,
  thumbnail: 60,
} as const;

export const maxWidth = {
  sm: 540,
  md: 720,
  lg: 960,
  xl: 1140,
  xxl: 1320,
} as const;

export const opacity = {
  disabled: 0.5,
  pressed: 0.82,
} as const;

export const duration = {
  instant: 100,
  fast: 200,
  normal: 300,
  slow: 500,
} as const;

export const spring = {
  gentle: { damping: 15, stiffness: 150, mass: 1 },
  snappy: { damping: 20, stiffness: 300, mass: 0.8 },
  bouncy: { damping: 12, stiffness: 200, mass: 1 },
} as const;

export const sizes = {
  borderRadius: radius,
  cardRadius: radius.lg,
  pill: radius.pill,
  touch: layout.touch,
  buttonHeight: layout.buttonHeight,
  inputHeight: layout.inputHeight,
  icon: layout.icon,
  avatar: layout.avatar,
  productImage: layout.productImage,
  thumbnail: layout.thumbnail,
  maxWidth,
} as const;

export default sizes;
