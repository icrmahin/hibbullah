import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { useThemeColors } from "../../providers/ThemeProvider";
import { radius } from "../../constants/sizes";
import { spacing } from "../../constants/spacing";

export default function ProductGridSkeleton({ cardWidth }: { cardWidth: number }) {
  const colors = useThemeColors();
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(0.58);

  useEffect(() => {
    if (reduceMotion) {
      opacity.value = 0.72;
      return;
    }
    opacity.value = withRepeat(withTiming(0.92, { duration: 900 }), -1, true);
    return () => cancelAnimation(opacity);
  }, [opacity, reduceMotion]);

  // One shared opacity animation drives every placeholder, keeping the shimmer
  // cost constant instead of creating an animation for each skeleton block.
  const pulseStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <View style={styles.grid} accessibilityRole="progressbar" accessibilityLabel="Loading products">
      {Array.from({ length: 4 }, (_, index) => (
        <View
          key={index}
          style={[
            styles.card,
            {
              width: cardWidth,
              backgroundColor: colors.backgroundAlt,
              borderColor: colors.borderLight,
            },
          ]}
        >
          <Animated.View style={[styles.image, { backgroundColor: colors.primarySoft }, pulseStyle]} />
          <View style={styles.copy}>
            <Animated.View style={[styles.line, styles.nameLine, { backgroundColor: colors.borderSoft }, pulseStyle]} />
            <Animated.View style={[styles.line, styles.metaLine, { backgroundColor: colors.borderSoft }, pulseStyle]} />
            <Animated.View style={[styles.line, styles.priceLine, { backgroundColor: colors.primaryMuted }, pulseStyle]} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
  card: { borderRadius: radius.lg, borderWidth: 1, overflow: "hidden" },
  image: { width: "100%", aspectRatio: 1 },
  copy: { padding: spacing.md, gap: spacing.sm },
  line: { height: 10, borderRadius: radius.pill },
  nameLine: { width: "88%" },
  metaLine: { width: "62%" },
  priceLine: { width: "44%", height: 14, marginTop: spacing.xxs },
});
