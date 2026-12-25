import { Pressable, StyleSheet, View, type ViewProps } from "react-native";
import { useThemeColors } from "../../providers/ThemeProvider";
import { radius } from "../../constants/sizes";
import { spacing } from "../../constants/spacing";

type CardProps = ViewProps & {
  onPress?: () => void;
  pressed?: boolean;
};

/**
 * One flat surface: 6px rectangle, 1px hairline, page-to-card lightness step.
 * A pressable card uses the same surface as its interactive container, so it
 * never draws a second border around a bordered child.
 */
export default function Card({
  onPress,
  pressed = false,
  style,
  children,
  ...props
}: CardProps) {
  const colors = useThemeColors();

  const cardStyle = [
    styles.card,
    {
      backgroundColor: colors.backgroundAlt,
      borderColor: colors.borderLight,
    },
    pressed && styles.pressed,
    style,
  ];

  if (onPress) {
    return (
      <Pressable
        {...props}
        onPress={onPress}
        accessibilityRole="button"
        android_ripple={{ color: colors.ripple.primary, borderless: false }}
        style={[cardStyle, styles.pressable]}
      >
        {children}
      </Pressable>
    );
  }

  return (
    <View style={cardStyle} {...props}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
  },
  pressable: {
    overflow: "hidden",
  },
  pressed: {
    opacity: 0.92,
  },
});
