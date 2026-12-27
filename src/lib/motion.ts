/**
 * Centralized, low-amplitude motion system for Hibbullah.
 *
 * Prefer native navigation transitions and UI-thread transforms/opacity. Keep motion
 * short and optional so interactions remain responsive on entry-level Android devices.
 */
import type { WithSpringConfig, WithTimingConfig } from "react-native-reanimated";

export const springConfigs = {
  press: { damping: 20, stiffness: 300, mass: 0.8 } as WithSpringConfig,
  page: { damping: 20, stiffness: 220, mass: 0.9 } as WithSpringConfig,
  card: { damping: 22, stiffness: 280, mass: 0.9 } as WithSpringConfig,
  sheet: { damping: 18, stiffness: 180, mass: 1 } as WithSpringConfig,
  bouncy: { damping: 12, stiffness: 200, mass: 1 } as WithSpringConfig,
  snap: { damping: 30, stiffness: 400, mass: 0.6 } as WithSpringConfig,
} as const;

export const timingConfigs = {
  instant: { duration: 100 } as WithTimingConfig,
  fast: { duration: 180 } as WithTimingConfig,
  normal: { duration: 220 } as WithTimingConfig,
  slow: { duration: 320 } as WithTimingConfig,
} as const;

export const compression = {
  subtle: 0.985,
  standard: 0.97,
  deep: 0.95,
} as const;

export const defaultSpringConfig: WithSpringConfig = springConfigs.press;
