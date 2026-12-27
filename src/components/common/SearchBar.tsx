import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from "react-native";
import { useThemeColors } from "../../providers/ThemeProvider";
import { radius, layout } from "../../constants/sizes";
import { spacing } from "../../constants/spacing";
import { fontFamily, fontSize, lineHeight } from "../../constants/typography";
import Icon from "./Icon";

type SearchBarProps = Omit<TextInputProps, "value" | "onChange" | "style" | "editable"> & {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  onSubmit?: () => void;
  onFocus?: () => void;
  onBlur?: () => void;
  /** Render a navigation trigger instead of an editable field. */
  onPress?: () => void;
};

export default function SearchBar({
  value,
  onChangeText,
  placeholder = "Search products",
  onSubmit,
  onFocus,
  onBlur,
  onPress,
  ...props
}: SearchBarProps) {
  const colors = useThemeColors();
  const wrapperStyle = [
    styles.wrapper,
    { backgroundColor: colors.backgroundAlt, borderColor: colors.borderLight },
  ];

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        android_ripple={{ color: colors.ripple.primary, borderless: false }}
        accessibilityRole="button"
        accessibilityLabel={props.accessibilityLabel ?? placeholder}
        style={wrapperStyle}
      >
        <Icon name="search" size={20} color={colors.textMuted} />
        <Text numberOfLines={1} style={[styles.input, { color: colors.textMuted }]}>
          {placeholder}
        </Text>
      </Pressable>
    );
  }

  return (
    <View style={wrapperStyle}>
      <Icon name="search" size={20} color={colors.textMuted} />
      <TextInput
        {...props}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        onSubmitEditing={onSubmit}
        onFocus={onFocus}
        onBlur={onBlur}
        returnKeyType="search"
        autoCorrect={false}
        autoCapitalize="none"
        accessibilityLabel={props.accessibilityLabel ?? placeholder}
        style={[styles.input, { color: colors.text }]}
      />
      {value ? (
        <Pressable
          onPress={() => onChangeText("")}
          android_ripple={{ color: colors.ripple.primary, borderless: false }}
          style={[styles.clearButton, { backgroundColor: colors.primarySoft }]}
          accessibilityRole="button"
          accessibilityLabel="Clear search"
        >
          <Icon name="close" size={14} color={colors.accent} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
    height: layout.inputHeight,
    overflow: "hidden",
  },
  input: {
    flex: 1,
    fontFamily: fontFamily.pjsRegular,
    fontSize: fontSize.bodySmall,
    lineHeight: fontSize.bodySmall * lineHeight.normal,
    paddingVertical: spacing.sm,
    marginLeft: spacing.sm,
  },
  clearButton: {
    width: 28,
    height: 28,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
});
