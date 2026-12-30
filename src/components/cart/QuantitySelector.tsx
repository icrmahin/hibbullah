import { useEffect, useState } from "react";
import { Alert, StyleSheet, TextInput, View } from "react-native";
import AnimatedPressable from "../common/AnimatedPressable";
import { useThemeColors } from "../../providers/ThemeProvider";
import { radius, opacity as opacityToken } from "../../constants/sizes";
import spacing from "../../constants/spacing";
import Icon from "../common/Icon";

export default function QuantitySelector({ value, onChange, min = 1, max = 99 }: {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
}) {
  const colors = useThemeColors();
  const [draft, setDraft] = useState(String(value));
  const safeMax = Math.max(min, max);
  const atMin = value <= min;
  const atMax = value >= safeMax;

  useEffect(() => { setDraft(String(value)); }, [value]);

  const commit = () => {
    const parsed = Number(draft);
    if (!Number.isInteger(parsed) || parsed < min) { setDraft(String(value)); return; }
    if (parsed > safeMax) {
      Alert.alert("Stock limit reached", `Only ${safeMax} unit(s) are currently available.`, [{ text: "OK" }]);
      setDraft(String(value));
      return;
    }
    if (parsed !== value) onChange(parsed);
    setDraft(String(parsed));
  };

  return (
    <View style={[styles.row, { borderColor: colors.borderLight }]}>
      <AnimatedPressable compression="subtle" onPress={() => onChange(Math.max(min, value - 1))} disabled={atMin} hitSlop={8} accessibilityRole="button" accessibilityLabel="Decrease quantity" style={[styles.control, atMin && { opacity: opacityToken.disabled }]}>
        <Icon name="remove" size={16} color={atMin ? colors.textMuted : colors.accent} />
      </AnimatedPressable>
      <TextInput
        value={draft}
        onChangeText={(text) => setDraft(text.replace(/[^0-9]/g, ""))}
        onBlur={commit}
        onSubmitEditing={commit}
        keyboardType="number-pad"
        returnKeyType="done"
        selectTextOnFocus
        maxLength={6}
        accessibilityRole="text"
        accessibilityLabel={`Quantity, ${value} selected, maximum ${safeMax}`}
        style={[styles.value, { color: colors.text }]}
      />
      <AnimatedPressable compression="subtle" onPress={() => onChange(Math.min(safeMax, value + 1))} disabled={atMax} hitSlop={8} accessibilityRole="button" accessibilityLabel="Increase quantity" style={[styles.control, atMax && { opacity: opacityToken.disabled }]}>
        <Icon name="add" size={16} color={atMax ? colors.textMuted : colors.accent} />
      </AnimatedPressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: spacing.xs, borderRadius: radius.pill, borderWidth: 1, paddingHorizontal: spacing.xs, minHeight: 32 },
  control: { width: 28, height: 28, alignItems: "center", justifyContent: "center", borderRadius: radius.pill, overflow: "hidden" },
  value: { minWidth: 34, height: 30, paddingHorizontal: 2, textAlign: "center", textAlignVertical: "center", fontFamily: "inherit", fontSize: 14, fontWeight: "600" },
});