import { StyleSheet, View, type ViewProps } from "react-native";
import AnimatedPressable from "./AnimatedPressable";
import { useThemeColors } from "../../providers/ThemeProvider";
import { radius } from "../../constants/sizes";
import { spacing } from "../../constants/spacing";

type CardProps = ViewProps & {
  onPress?: () => void;
  pressed?: boolean;
};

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
    { backgroundColor: colors.backgroundAlt },
    pressed && styles.pressed,
    style,
  ];

  if (onPress) {
    return (
      <AnimatedPressable
        {...props}
        onPress={onPress}
        compression="subtle"
        accessibilityRole="button"
        android_ripple={{ color: colors.ripple.primary, borderless: false }}
        style={[cardStyle, styles.pressable]}
      >
        {children}
      </AnimatedPressable>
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
    opacity: 0.94,
  },
});
