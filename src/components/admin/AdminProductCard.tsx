import { StyleSheet, Text, View } from "react-native";
import AnimatedPressable from "../common/AnimatedPressable";
import { useThemeColors } from "../../providers/ThemeProvider";
import { radius } from "../../constants/sizes";
import { spacing } from "../../constants/spacing";
import { fontFamily, fontSize, lineHeight } from "../../constants/typography";
import type { Product } from "../../types/product";
import ProductImage from "../products/ProductImage";
import ProductPrice from "../products/ProductPrice";
import StatusBadge from "../common/StatusBadge";
import { statusTone } from "../../utils/statusTone";

export default function AdminProductCard({
  product,
  onPress,
}: {
  product: Product;
  onPress?: (product: Product) => void;
}) {
  const colors = useThemeColors();
  // The product's own threshold — two screens disagreeing about what "low"
  // means is a data bug wearing a UI costume.
  const low = product.stock > 0 && product.stock < product.lowStockThreshold;
  const stockKey = !product.isActive ? "INACTIVE" : product.stock === 0 ? "OUT_OF_STOCK" : low ? "LOW" : "ACTIVE";

  return (
    <AnimatedPressable compression="subtle"
      android_ripple={{ color: colors.ripple.primary, borderless: false }}
      style={[
        styles.card,
        { backgroundColor: colors.backgroundAlt },
      ]}
      onPress={() => onPress?.(product)}
      accessibilityRole="button"
      accessibilityLabel={`Edit ${product.name}`}
    >
      <View style={{ padding: spacing.sm }}>
        <ProductImage
          uri={product.primaryImage ?? product.image}
          recyclingKey={product.id}
          style={styles.image}
        />
      </View>
      <View style={styles.content}>
        <View style={styles.topRow}>
          <Text style={[styles.name, { color: colors.text }]} numberOfLines={2}>
            {product.name}
          </Text>
          <StatusBadge
            label={
              !product.isActive
                ? "Inactive"
                : product.stock === 0
                  ? "Out of stock"
                  : low
                    ? "Low stock"
                    : "Active"
            }
            tone={statusTone(stockKey)}
          />
        </View>
        {/* Brand and generic share one line only when at least one exists. Either can
            now be blank (both optional on the add form), and " · X" or "X · " with a
            dangling separator reads as a rendering bug — so the line is built from
            whichever halves exist, and omitted entirely when neither does. */}
        {(() => {
          const parts = [product.companyName, product.genericName].filter(
            (p) => p != null && p.trim().length > 0,
          );
          return parts.length > 0 ? (
            <Text style={[styles.meta, { color: colors.textMuted }]}>{parts.join(" · ")}</Text>
          ) : null;
        })()}
        <View style={styles.footer}>
          <ProductPrice price={product.price} originalPrice={product.originalPrice} discountPercent={product.discountPercent} />
          {/* Neutral ink: the badge above already carries the stock status, so
              colouring the count too would signal by colour alone. */}
          <Text
            style={[
              styles.stock,
              { color: colors.textMuted },
            ]}
          >
            {product.stock} units
          </Text>
        </View>
      </View>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    borderRadius: radius.lg,
    overflow: "hidden",
    alignItems: "center",
  },
  image: { width: 88, height: 88, borderRadius: radius.lg },
  content: { flex: 1, padding: spacing.md, gap: spacing.xs },
  topRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
  },
  name: {
    flex: 1,
    fontFamily: fontFamily.pjsSemiBold,
    fontSize: fontSize.subhead,
    lineHeight: fontSize.subhead * lineHeight.tight,
  },
  meta: {
    fontFamily: fontFamily.pjsRegular,
    fontSize: fontSize.caption,
    lineHeight: fontSize.caption * lineHeight.normal,
  },
  footer: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    marginTop: spacing.xs,
  },
  stock: {
    fontFamily: fontFamily.pjsSemiBold,
    fontSize: fontSize.caption,
    lineHeight: fontSize.caption * lineHeight.normal,
  },
});
