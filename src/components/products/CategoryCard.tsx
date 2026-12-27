import { StyleSheet, Text, View } from "react-native";
import AnimatedPressable from "../common/AnimatedPressable";
import Icon from "../common/Icon";
import { useThemeColors } from "../../providers/ThemeProvider";
import { radius } from "../../constants/sizes";
import { spacing } from "../../constants/spacing";
import { fontFamily, fontSize, lineHeight } from "../../constants/typography";
import type { Category } from "../../types/category";

/** Compact discovery tile sized for a horizontally scrolling home category rail. */
export default function CategoryCard({
  category,
  onPress,
}: {
  category: Category;
  onPress?: () => void;
}) {
  const colors = useThemeColors();

  return (
    <AnimatedPressable
      compression="subtle"
      style={[styles.card, { backgroundColor: colors.backgroundAlt, borderColor: colors.borderLight }]}
      onPress={onPress}
      android_ripple={{ color: colors.ripple.primary, borderless: false }}
      accessibilityRole="button"
      accessibilityLabel={"Browse " + category.name + ", " + (category.productCount ?? 0) + " products"}
    >
      <View style={[styles.iconWell, { backgroundColor: colors.primarySoft }]}>
        <Icon name="category" size={19} color={colors.accent} />
      </View>
      <Text style={[styles.name, { color: colors.text }]} numberOfLines={2}>
        {category.name}
      </Text>
      <Text style={[styles.meta, { color: colors.textMuted }]} numberOfLines={1}>
        {category.productCount ?? 0} products
      </Text>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  card: {
    width: 132,
    minHeight: 116,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    gap: spacing.xs,
    overflow: "hidden",
  },
  iconWell: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  name: {
    fontFamily: fontFamily.pjsSemiBold,
    fontSize: fontSize.footnote,
    lineHeight: fontSize.footnote * lineHeight.tight,
  },
  meta: {
    fontFamily: fontFamily.pjsRegular,
    fontSize: fontSize.micro,
    lineHeight: fontSize.micro * lineHeight.normal,
  },
});
