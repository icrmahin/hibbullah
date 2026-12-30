import { StyleSheet, Text, View } from "react-native";
import AnimatedPressable from "../common/AnimatedPressable";
import Icon from "../common/Icon";
import { useThemeColors } from "../../providers/ThemeProvider";
import { radius } from "../../constants/sizes";
import spacing from "../../constants/spacing";
import { fontFamily, fontSize, lineHeight } from "../../constants/typography";

export default function CompanyCard({ name, onPress }: { name: string; onPress?: () => void }) {
  const colors = useThemeColors();
  return (
    <AnimatedPressable compression="subtle" onPress={onPress}
      style={[styles.card, { backgroundColor: colors.backgroundAlt, borderColor: colors.borderLight }]}
      accessibilityRole="button" accessibilityLabel={"Search medicines from " + name}>
      <View style={[styles.iconWell, { backgroundColor: colors.primarySoft }]}><Icon name="business" size={18} color={colors.accent} /></View>
      <Text numberOfLines={2} style={[styles.name, { color: colors.text }]}>{name}</Text>
      <Text style={[styles.meta, { color: colors.textMuted }]}>View medicines</Text>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  card: { width: 132, minHeight: 92, padding: spacing.sm, borderRadius: radius.md, borderWidth: 1, gap: spacing.xxs, overflow: "hidden" },
  iconWell: { width: 30, height: 30, borderRadius: radius.sm, alignItems: "center", justifyContent: "center" },
  name: { fontFamily: fontFamily.pjsSemiBold, fontSize: fontSize.footnote, lineHeight: fontSize.footnote * lineHeight.tight },
  meta: { fontFamily: fontFamily.pjsRegular, fontSize: fontSize.micro, lineHeight: fontSize.micro * lineHeight.normal },
});