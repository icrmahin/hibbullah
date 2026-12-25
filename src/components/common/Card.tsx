import { Pressable, StyleSheet, View, type ViewProps } from "react-native";
import { useThemeColors } from "../../providers/ThemeProvider";
import { radius } from "../../constants/sizes";
import { spacing } from "../../constants/spacing";

type CardProps = ViewProps & {
  onPress?: () => void;
  pressed?: boolean;
};

/**
 * One flat, borderless surface: the page-to-card lightness step provides separation.
 * A pressable card uses the same surface as its interactive container, so it
 * never draws a second edge around a bordered child.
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
  },
  pressable: {
    overflow: "hidden",
  },
  pressed: {
    opacity: 0.92,
  },
});
