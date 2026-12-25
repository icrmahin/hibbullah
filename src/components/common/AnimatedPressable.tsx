import { type ReactNode } from "react";
import {
  Pressable,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { useThemeColors } from "../../providers/ThemeProvider";

type Compression = "subtle" | "standard" | "deep";

type AnimatedPressableProps = Omit<
  PressableProps,
  "style" | "children" | "android_ripple"
> & {
  children: ReactNode;
  compression?: Compression;
  style?: StyleProp<ViewStyle>;
  android_ripple?: PressableProps["android_ripple"];
};

const ReanimatedPressable = Animated.createAnimatedComponent(Pressable);

const SCALE: Record<Compression, number> = {
  subtle: 0.985,
  standard: 0.97,
  deep: 0.95,
};

/** Native ripple plus a restrained Reanimated press response. */
export default function AnimatedPressable({
  children,
  compression = "subtle",
  disabled = false,
  android_ripple,
  style,
  onPressIn,
  onPressOut,
  ...props
}: AnimatedPressableProps) {
  const colors = useThemeColors();
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn: NonNullable<PressableProps["onPressIn"]> = (event) => {
    if (!disabled && !reduceMotion) {
      scale.value = withSpring(SCALE[compression], {
        damping: 20,
        stiffness: 300,
        mass: 0.8,
      });
    }
    onPressIn?.(event);
  };

  const handlePressOut: NonNullable<PressableProps["onPressOut"]> = (event) => {
    scale.value = reduceMotion
      ? 1
      : withSpring(1, {
          damping: 20,
          stiffness: 300,
          mass: 0.8,
        });
    onPressOut?.(event);
  };

  return (
    <ReanimatedPressable
      {...props}
      disabled={disabled}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      android_ripple={
        android_ripple ?? { color: colors.ripple.primary, borderless: false }
      }
      style={[animatedStyle, style]}
    >
      {children}
    </ReanimatedPressable>
  );
}
