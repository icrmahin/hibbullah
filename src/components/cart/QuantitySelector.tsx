import { useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import AnimatedPressable from "../common/AnimatedPressable";
import { useThemeColors } from "../../providers/ThemeProvider";
import { radius, opacity as opacityToken } from "../../constants/sizes";
import spacing from "../../constants/spacing";
import { fontFamily, fontSize, lineHeight } from "../../constants/typography";
import Icon from "../common/Icon";

export default function QuantitySelector({ value, onChange, min = 1, max = 99 }: {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
}) {
  const colors = useThemeColors();
  const [draft, setDraft] = useState(String(value));
  const [showStockWarning, setShowStockWarning] = useState(false);
  const safeMax = Math.max(0, max);
  const atMin = value <= min;
  const atMax = value >= safeMax;

  useEffect(() => { setDraft(String(value)); }, [value]);

  const commit = () => {
    const parsed = Number(draft);
    if (!Number.isInteger(parsed)) { setDraft(String(value)); return; }
    if (parsed > safeMax) { setShowStockWarning(true); setDraft(String(value)); return; }
    if (parsed < min) { setDraft(String(value)); return; }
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
      <Modal visible={showStockWarning} transparent animationType="fade" onRequestClose={() => setShowStockWarning(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.warningCard, { backgroundColor: colors.backgroundAlt, borderColor: colors.danger }]}>
            <Text style={[styles.warningTitle, { color: colors.danger }]}>Stock limit reached</Text>
            <Text style={[styles.warningMessage, { color: colors.text }]}>Only {safeMax} unit(s) are currently available. Reduce the quantity to continue.</Text>
            <Pressable onPress={() => setShowStockWarning(false)} style={[styles.warningButton, { backgroundColor: colors.danger }]}><Text style={styles.warningButtonText}>Got it</Text></Pressable>
          </View>
        </View>
      </Modal>

    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: spacing.xs, borderRadius: radius.pill, borderWidth: 1, paddingHorizontal: spacing.xs, minHeight: 32 },
  control: { width: 28, height: 28, alignItems: "center", justifyContent: "center", borderRadius: radius.pill, overflow: "hidden" },
  value: { minWidth: 34, height: 30, paddingHorizontal: 2, textAlign: "center", textAlignVertical: "center", fontFamily: fontFamily.pjsSemiBold, fontSize: fontSize.footnote, lineHeight: fontSize.footnote * lineHeight.normal },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(10, 15, 25, 0.42)", alignItems: "center", justifyContent: "center", padding: spacing.xl },
  warningCard: { width: "100%", maxWidth: 340, borderWidth: 1.5, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm },
  warningTitle: { fontFamily: fontFamily.pjsBold, fontSize: fontSize.subhead },
  warningMessage: { fontFamily: fontFamily.pjsRegular, fontSize: fontSize.bodySmall, lineHeight: fontSize.bodySmall * lineHeight.normal },
  warningButton: { alignSelf: "flex-end", borderRadius: radius.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, marginTop: spacing.xs },
  warningButtonText: { color: "#FFFFFF", fontFamily: fontFamily.pjsSemiBold, fontSize: fontSize.footnote },
});