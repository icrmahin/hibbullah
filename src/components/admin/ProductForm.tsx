import { useMemo, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import sizes from "../../constants/sizes";
import spacing from "../../constants/spacing";
import { fontFamily, fontSize, lineHeight } from "../../constants/typography";
import { useBottomInset } from "../../hooks/useBottomInset";
import { useCompanies, useCategories } from "../../hooks/useProducts";
import { useThemeColors } from "../../providers/ThemeProvider";
import type { ProductUpdate } from "../../services/products";
import type { Product } from "../../types/product";
import { formatCurrency, getSalePrice, parseMoneyInput, roundMoney } from "../../utils/currency";
import { hapticError, hapticSelect, hapticSuccess } from "../../utils/haptics";
import { randomUuid } from "../../utils/uuid";
import { isEmpty, parseDiscountPercent } from "../../utils/validation";
import Button from "../common/Button";
import Chip from "../common/Chip";
import ImageUpload from "../common/ImageUpload";
import Input from "../common/Input";

export type ProductFormInput = Omit<ProductUpdate, "stock"> & {
  id?: string;
  name: string;
  companyName: string;
  categoryId: string | null;
  description: string;
  price: number;
  /**
   * Optional because an edit that did not touch the stock field must leave
   * stock alone. `updateProduct` treats a defined stock as a target total
   * and redistributes batches to reach it, so re-sending the value loaded
   * with the form would silently undo sales/restocks that happened since.
   */
  stock?: number;
  unit: string;
  isActive: boolean;
};

type ProductFormProps = {
  product?: Product;
  /**
   * Uploads the picked file to Cloudinary and returns the stored URL.
   *
   * The form passes its product id because the image has to be uploaded to
   * `products/<id>` before the product row exists.
   */
  onUploadImage: (
    localUri: string,
    slot: "primary" | "secondary",
    productId: string,
  ) => Promise<string>;
  submitLabel: string;
  onSubmit: (input: ProductFormInput) => Promise<void>;
};

const SOLD_AS = [
  { label: "Pack", value: "pack" },
  { label: "Bottle", value: "bottle" },
  { label: "Box", value: "box" },
] as const;

type OptionalField = "costPrice" | "stock" | "expiryDate";

export default function ProductForm({
  product,
  onUploadImage,
  submitLabel,
  onSubmit,
}: ProductFormProps) {
  const colors = useThemeColors();
  const bottomInset = useBottomInset();
  const isEditing = Boolean(product);

  const [productId] = useState(() => product?.id ?? randomUuid());

  const [name, setName] = useState(product?.name ?? "");
  const [companyName, setCompanyName] = useState(product?.companyName ?? "");
  // Mirrors the category selection: set when the admin taps an existing company
  // suggestion so we do not warn against the very value we just offered.
  const [selectedCompanyName, setSelectedCompanyName] = useState<string | null>(
    product?.companyName ?? null,
  );
  const [categoryName, setCategoryName] = useState(product?.categoryName ?? "");
  // A missing category is stored as NULL; the mapper represents it as ''. Use
  // `||` so that empty string never reaches a uuid column on update.
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(
    product?.categoryId || null,
  );
  const [unit, setUnit] = useState(product?.unit ?? "pack");
  const [description, setDescription] = useState(product?.description ?? "");
  const [regularPrice, setRegularPrice] = useState(() => {
    if (!product) return "";
    const discounted =
      (product.discountPercent ?? 0) > 0 && product.originalPrice != null;
    return String(discounted ? product.originalPrice : product.price);
  });
  const [costPrice, setCostPrice] = useState(
    product?.costPrice != null ? String(product.costPrice) : "",
  );
  const [discountPercent, setDiscountPercent] = useState(
    product && (product.discountPercent ?? 0) > 0
      ? String(product.discountPercent)
      : "",
  );
  const [stock, setStock] = useState(product ? String(product.stock) : "");
  const [lowStockThreshold, setLowStockThreshold] = useState(
    product ? String(product.lowStockThreshold) : "50",
  );
  const [primaryImage, setPrimaryImage] = useState<string | null>(
    product?.primaryImage ?? product?.image ?? null,
  );
  const [secondaryImage, setSecondaryImage] = useState<string | null>(
    product?.secondaryImage ?? null,
  );
  const [expiryDate, setExpiryDate] = useState(product?.expiryDate ?? "");
  const [isActive, setIsActive] = useState(product?.isActive ?? true);
  const [isFeatured, setIsFeatured] = useState(product?.isFeatured ?? false);

  // Existing company names, refreshed as the admin types, used for suggestions
  // and duplicate detection. `products.company_name` is the source of truth.
  const { data: companies } = useCompanies(companyName)
  const trimmedCompany = companyName.trim()
  const lowerCompany = trimmedCompany.toLowerCase()

  const suggestions = useMemo(() => {
    if (!trimmedCompany) return []
    return (companies || [])
      .filter(
        (n) =>
          n.toLowerCase() !== lowerCompany &&
          n.toLowerCase().includes(lowerCompany),
      )
      .slice(0, 8)
  }, [companies, trimmedCompany, lowerCompany])

  // Warn when the typed name reuses an existing company (case-insensitive),
  // unless it is the product's own current company while editing or a suggestion
  // the admin deliberately picked.
  const companyWarning = useMemo(() => {
    if (!trimmedCompany) return null
    const exists = (companies || []).some((n) => n.toLowerCase() === lowerCompany)
    const isOwn =
      isEditing &&
      product &&
      product.companyName &&
      product.companyName.trim().toLowerCase() === lowerCompany
    const isPicked = selectedCompanyName?.trim().toLowerCase() === lowerCompany
    return exists && !isOwn && !isPicked ? 'This company name already exists.' : null
  }, [companies, trimmedCompany, lowerCompany, isEditing, product, selectedCompanyName])

  // Existing categories, refreshed as the admin types, used for suggestions
  // and duplicate detection. `categories` is the source of truth.
  const { data: categories } = useCategories(categoryName)
  const trimmedCategory = categoryName.trim()
  const lowerCategory = trimmedCategory.toLowerCase()

  const categorySuggestions = useMemo(() => {
    if (!trimmedCategory) return []
    return (categories || [])
      .filter((c) => c.name.toLowerCase().includes(lowerCategory))
      .slice(0, 8)
  }, [categories, trimmedCategory, lowerCategory])

  // Warn when the typed name reuses an existing category (case-insensitive),
  // unless it is the product's own current category while editing, or the
  // admin has explicitly selected it from the suggestions.
  const categoryWarning = useMemo(() => {
    if (!trimmedCategory) return null
    const exists = (categories || []).some((c) => c.name.toLowerCase() === lowerCategory)
    const isOwn =
      isEditing &&
      product &&
      product.categoryName &&
      product.categoryName.trim().toLowerCase() === lowerCategory
    return exists && !isOwn && !selectedCategoryId
      ? 'This category already exists.'
      : null
  }, [
    categories,
    trimmedCategory,
    lowerCategory,
    isEditing,
    product,
    selectedCategoryId,
  ])

  const [touched, setTouched] = useState<Partial<Record<OptionalField, boolean>>>(
    {},
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const markTouched = (field: OptionalField) =>
    setTouched((prev) => (prev[field] ? prev : { ...prev, [field]: true }));

  const [uploadingSlot, setUploadingSlot] = useState<
    "primary" | "secondary" | null
  >(null);
  const [imageError, setImageError] = useState<string | null>(null);

  const parsedDiscount = parseDiscountPercent(discountPercent);
  const discountValue = parsedDiscount.ok ? parsedDiscount.percent : 0;
  const regularPriceValue = parseMoneyInput(regularPrice) ?? 0;
  const salePricePreview = parsedDiscount.ok ? getSalePrice(regularPriceValue, discountValue) : regularPriceValue;
  const savingsPreview = roundMoney(Math.max(0, regularPriceValue - salePricePreview));
  const purchaseCostValue = costPrice ? parseMoneyInput(costPrice) : null;
  const estimatedUnitMargin = purchaseCostValue !== null
    ? roundMoney(salePricePreview - purchaseCostValue)
    : null;

  const validate = useMemo(() => {
    const next: Record<string, string> = {};

    if (isEmpty(name)) next.name = "Write the medicine name.";

    const regularPriceNum = parseMoneyInput(regularPrice);
    if (isEmpty(regularPrice)) next.price = "Write the regular selling price.";
    else if (regularPriceNum === null || regularPriceNum <= 0)
      next.price = "Enter a valid price with up to two decimal places.";

    const discount = parseDiscountPercent(discountPercent);
    if (!discount.ok) next.discountPercent = discount.message;
    else if (
      discount.percent > 0 &&
      discount.percent < 100 &&
      regularPriceNum !== null &&
      getSalePrice(regularPriceNum, discount.percent) === regularPriceNum
    ) {
      next.discountPercent = "This percentage is too small to change the price at 2-decimal precision.";
    }
    const costNum = costPrice ? parseMoneyInput(costPrice) : null;
    if (costPrice) {
      if (costNum === null || costNum < 0)
        next.costPrice = "Enter a valid cost price with up to two decimal places.";
      else if (regularPriceNum !== null && costNum > regularPriceNum)
        next.costPrice =
          "Purchase cost cannot exceed the regular selling price. Check both numbers.";
    }

    if (isEditing && !touched.stock) {
      // no validation
    } else if (isEmpty(stock)) {
      next.stock = "Write how many you have.";
    } else {
      const stockNum = Number(stock);
      if (Number.isNaN(stockNum) || stockNum < 0 || !Number.isInteger(stockNum))
        next.stock = "Write a whole number.";
    }

    if (isEmpty(lowStockThreshold)) {
      next.lowStockThreshold = "Write the warning point.";
    } else {
      const thresholdNum = Number(lowStockThreshold);
      if (
        Number.isNaN(thresholdNum) ||
        thresholdNum < 0 ||
        !Number.isInteger(thresholdNum)
      )
        next.lowStockThreshold = "Write a whole number of 0 or more.";
    }

    if (expiryDate) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(expiryDate.trim()))
        next.expiryDate =
          "Write it as 2027-05-12 — four digits for the year, then two, then two.";
      else if (Number.isNaN(Date.parse(expiryDate.trim())))
        next.expiryDate = "That is not a real date. Write it as 2027-05-12.";
    }

    if (!primaryImage)
      next.primaryImage = "Add a photo of the medicine — it is how customers find it.";

    return next;
  }, [
    name,
    regularPrice,
    costPrice,
    discountPercent,
    stock,
    lowStockThreshold,
    expiryDate,
    primaryImage,
    isEditing,
    touched.stock,
  ]);

  const handleSubmit = async () => {
    const validation = validate;
    setErrors(validation);
    if (Object.keys(validation).length > 0) {
      setSubmitError("Please fix the fields marked above.");
      return;
    }

    setSaving(true);
    setSubmitError(null);
    try {
      const percent = discountValue;

      // Resolve category: use an explicitly selected category, otherwise find or
      // create (case-insensitive) from the typed name; empty → null.
      const trimmedCategory = categoryName.trim();
      let resolvedCategoryId: string | null = selectedCategoryId || null;
      if (!resolvedCategoryId && trimmedCategory) {
        const { findCategoryByName, createCategory } = await import("../../services/products");
        const existing = await findCategoryByName(trimmedCategory);
        if (existing) {
          resolvedCategoryId = existing.id;
        } else {
          const created = await createCategory({ name: trimmedCategory });
          resolvedCategoryId = created.id;
        }
      }

      const payload: ProductFormInput = {
        name: name.trim(),
        companyName: companyName.trim(),
        categoryId: resolvedCategoryId,
        description: description.trim(),
        price:
          percent > 0 ? getSalePrice(regularPriceValue, percent) : regularPriceValue,
        lowStockThreshold: Number(lowStockThreshold),
        unit: unit.trim() || "pack",
        primaryImage,
        secondaryImage,
        isActive,
        isFeatured,
        originalPrice: percent > 0 ? regularPriceValue : null,
        discountPercent: percent > 0 ? percent : null,
      };

      if (!isEditing) payload.id = productId;

      if (!isEditing || touched.stock) payload.stock = Number(stock);
      if (!isEditing || touched.costPrice)
        payload.costPrice = costPrice ? (parseMoneyInput(costPrice) ?? null) : null;
      if (!isEditing || touched.expiryDate)
        payload.expiryDate = expiryDate.trim() || null;

      await onSubmit(payload);
      hapticSuccess();
    } catch (err) {
      hapticError();
      setSubmitError(
        err instanceof Error
          ? err.message
          : "Could not save the product. Please try again.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handlePickImage = async (
    localUri: string,
    slot: "primary" | "secondary",
  ) => {
    setUploadingSlot(slot);
    setImageError(null);
    try {
      const url = await onUploadImage(localUri, slot, productId);
      if (slot === "primary") setPrimaryImage(url);
      else setSecondaryImage(url);
    } catch (err) {
      setImageError(
        err instanceof Error ? err.message : "Could not upload the image.",
      );
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleRemoveImage = (slot: "primary" | "secondary") => {
    if (slot === "primary") setPrimaryImage(null);
    else setSecondaryImage(null);
  };

  const SECTION = (label: string) => (
    <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>
      {label}
    </Text>
  );

  const busy = saving || uploadingSlot !== null;

  return (
    <>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.container,
          { paddingBottom: bottomInset },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.form, { backgroundColor: colors.backgroundAlt }]}>
          {SECTION("1 · The medicine")}

          <View style={styles.row}>
            <View style={styles.field}>
              <Input
                label="Medicine name"
                value={name}
                onChangeText={setName}
                error={errors.name}
                placeholder="e.g. Napa Extra 500 mg"
              />
            </View>
            <View style={styles.field}>
              <Input
                label="Company"
                value={companyName}
                onChangeText={(value) => {
                  setCompanyName(value);
                  setSelectedCompanyName(null);
                }}
                error={errors.companyName}
                placeholder="e.g. Square Pharmaceuticals"
              />
              {companyWarning && (
                <Text style={[styles.caption, { color: colors.textMuted }]}>
                  {companyWarning}
                </Text>
              )}
              {suggestions.length > 0 && (
                <View style={styles.suggestions}>
                  {suggestions.map((suggestion) => (
                    <Pressable
                      key={suggestion}
                      onPress={() => {
                        setCompanyName(suggestion);
                        setSelectedCompanyName(suggestion);
                      }}
                      style={[
                        styles.suggestion,
                        {
                          backgroundColor: colors.backgroundAlt,
                          borderColor: colors.borderLight,
                        },
                      ]}
                    >
                      <Text style={[styles.suggestionText, { color: colors.text }]}>
                        {suggestion}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
          </View>

          <View style={styles.row}>
            <View style={styles.field}>
              <Input
                label="Category (optional)"
                value={categoryName}
                onChangeText={(v) => {
                  setCategoryName(v)
                  setSelectedCategoryId(null)
                }}
                error={errors.categoryId}
                placeholder="e.g. Pain relief"
                autoCapitalize="words"
                suffix={
                  (categoryName.trim() || selectedCategoryId) && (
                    <Pressable
                      onPress={() => {
                        setCategoryName("")
                        setSelectedCategoryId(null)
                      }}
                      accessibilityLabel="Clear category"
                    >
                      <Text style={[styles.clearText, { color: colors.textMuted }]}>×</Text>
                    </Pressable>
                  )
                }
              />
              {categoryWarning && (
                <Text style={[styles.caption, { color: colors.textMuted }]}>
                  {categoryWarning}
                </Text>
              )}
              {categorySuggestions.length > 0 && (
                <View style={styles.suggestions}>
                  {categorySuggestions.map((category) => (
                    <Pressable
                      key={category.id}
                      onPress={() => {
                        setCategoryName(category.name)
                        setSelectedCategoryId(category.id)
                      }}
                      style={[
                        styles.suggestion,
                        {
                          backgroundColor: colors.backgroundAlt,
                          borderColor: colors.borderLight,
                        },
                      ]}
                    >
                      <Text style={[styles.suggestionText, { color: colors.text }]}>
                        {category.name}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
            <View style={styles.field}>
              <Text style={[styles.fieldLabel, { color: colors.text }]}>
                Sold as
              </Text>
              <View style={styles.chipRow}>
                {SOLD_AS.map((option) => (
                  <Chip
                    key={option.value}
                    label={option.label}
                    selected={unit === option.value}
                    onPress={() => setUnit(option.value)}
                  />
                ))}
              </View>
            </View>
          </View>

          {SECTION("2 · Price & stock")}

          <View style={styles.row}>
            <View style={styles.field}>
              <Input
                label="Regular price (before discount)"
                value={regularPrice}
                onChangeText={setRegularPrice}
                keyboardType="decimal-pad"
                error={errors.price}
                placeholder="e.g. 120.00"
              />
            </View>
            <View style={styles.field}>
              <Input
                label="Discount (%)"
                value={discountPercent}
                onChangeText={setDiscountPercent}
                keyboardType="numeric"
                error={errors.discountPercent}
                placeholder="e.g. 10"
              />
            </View>
          </View>
          {!isEmpty(regularPrice) && !errors.price && parsedDiscount.ok ? (
            <Text style={[styles.caption, { color: colors.textMuted }]}>
              Customer pays {formatCurrency(salePricePreview)} each
              {discountValue > 0
                ? ` · Saves ${formatCurrency(savingsPreview)} each`
                : ""}
            </Text>
          ) : null}
          {estimatedUnitMargin !== null && estimatedUnitMargin < 0 ? (
            <Text style={[styles.error, { color: colors.danger }]}>
              This promotion sells {formatCurrency(Math.abs(estimatedUnitMargin))} below purchase cost per unit.
            </Text>
          ) : null}
          <View style={styles.row}>
            <View style={styles.field}>
              <Input
                label="Purchase cost (per unit)"
                value={costPrice}
                onChangeText={(v) => {
                  setCostPrice(v);
                  markTouched("costPrice");
                }}
                keyboardType="decimal-pad"
                error={errors.costPrice}
                placeholder="e.g. 100.00"
              />
            </View>
            <View style={styles.field}>
              <Input
                label="Total Stock"
                value={stock}
                onChangeText={(v) => {
                  setStock(v);
                  markTouched("stock");
                }}
                keyboardType="numeric"
                error={errors.stock}
                placeholder="e.g. 50"
              />
            </View>
          </View>

          <View style={styles.row}>
            <View style={styles.field}>
              <Input
                label="Expiry date"
                value={expiryDate}
                onChangeText={(v) => {
                  setExpiryDate(v);
                  markTouched("expiryDate");
                }}
                placeholder="2027-05-12"
                error={errors.expiryDate}
                autoCapitalize="none"
              />
            </View>
            <View style={styles.field}>
              <Input
                label="Low-stock warning at"
                value={lowStockThreshold}
                onChangeText={setLowStockThreshold}
                keyboardType="numeric"
                error={errors.lowStockThreshold}
                placeholder="e.g. 50"
              />
              {!errors.lowStockThreshold ? (
                <Text style={[styles.error, { color: colors.textMuted }]}>
                  0 = only warn when out of stock
                </Text>
              ) : null}
            </View>
          </View>

          {SECTION("3 · Photo")}

          <View style={styles.imageRow}>
            <View style={styles.imageSlot}>
              <ImageUpload
                label="Medicine photo"
                uri={primaryImage}
                uploading={uploadingSlot === "primary"}
                onPick={(uri) => void handlePickImage(uri, "primary")}
                onRemove={() => handleRemoveImage("primary")}
              />
              {errors.primaryImage ? (
                <Text style={[styles.error, { color: colors.danger }]}>
                  {errors.primaryImage}
                </Text>
              ) : null}
            </View>
            <View style={styles.imageSlot}>
              <ImageUpload
                label="Box photo"
                variant="compact"
                optional
                uri={secondaryImage}
                uploading={uploadingSlot === "secondary"}
                onPick={(uri) => void handlePickImage(uri, "secondary")}
                onRemove={() => handleRemoveImage("secondary")}
              />
            </View>
          </View>
          {imageError && !uploadingSlot ? (
            <Text style={[styles.error, { color: colors.danger }]}>
              {imageError}
            </Text>
          ) : null}

          <View style={styles.row}>
            <View style={styles.field}>
              <Input
                label="About this medicine (optional)"
                value={description}
                onChangeText={setDescription}
                multiline
                error={errors.description}
                placeholder="What it is used for, and how it is taken"
              />
            </View>
          </View>

          <View
            style={[styles.switches, { borderTopColor: colors.borderSoft }]}
          >
            <View style={styles.switchRow}>
              <View style={styles.switchText}>
                <Text style={[styles.switchLabel, { color: colors.text }]}>
                  Show on home page
                </Text>
              </View>
              <Switch
                value={isFeatured}
                onValueChange={(v) => {
                  hapticSelect();
                  setIsFeatured(v);
                }}
                trackColor={{
                  false: colors.border,
                  true: colors.primarySoft,
                }}
                thumbColor={isFeatured ? colors.accent : colors.textMuted}
                accessibilityLabel="Show on home page"
              />
            </View>
            <View style={styles.switchRow}>
              <View style={styles.switchText}>
                <Text style={[styles.switchLabel, { color: colors.text }]}>
                  Selling now
                </Text>
              </View>
              <Switch
                value={isActive}
                onValueChange={(v) => {
                  hapticSelect();
                  setIsActive(v);
                }}
                trackColor={{ false: colors.border, true: colors.primarySoft }}
                thumbColor={isActive ? colors.accent : colors.textMuted}
                accessibilityLabel="Selling now"
              />
            </View>
          </View>
        </View>
      </ScrollView>

      <View
        style={[
          styles.footer,
          {
            borderTopColor: colors.borderSoft,
            backgroundColor: colors.background,
          },
        ]}
      >
        {submitError ? (
          <Text style={[styles.submitError, { color: colors.danger }]}>
            {submitError}
          </Text>
        ) : null}
        <Button
          title={saving ? "Saving..." : submitLabel}
          onPress={handleSubmit}
          loading={saving}
          disabled={busy}
          fullWidth
        />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  container: {
    padding: spacing.lg,
    alignSelf: "center",
    width: "100%",
    maxWidth: 720,
  },
  form: {
    gap: spacing.md,
    borderRadius: sizes.cardRadius,
    padding: spacing.lg,
  },
  sectionLabel: {
    fontFamily: fontFamily.pjsSemiBold,
    fontSize: fontSize.micro,
    lineHeight: fontSize.micro * lineHeight.normal,
    marginTop: spacing.sm,
  },
  fieldLabel: {
    fontFamily: fontFamily.pjsSemiBold,
    fontSize: fontSize.bodySmall,
    lineHeight: fontSize.bodySmall * lineHeight.normal,
  },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.md,
  },
  field: {
    flexGrow: 1,
    flexBasis: 240,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  imageRow: {
    flexDirection: "row",
    gap: spacing.md,
  },
  imageSlot: { flex: 1 },
  switches: {
    gap: spacing.sm,
    borderTopWidth: 1,
    paddingTop: spacing.md,
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 44,
    gap: spacing.md,
  },
  switchText: { flex: 1, gap: spacing.xxs },
  switchLabel: {
    fontFamily: fontFamily.pjsSemiBold,
    fontSize: fontSize.subhead,
    lineHeight: fontSize.subhead * lineHeight.normal,
  },
  error: {
    fontFamily: fontFamily.pjsRegular,
    fontSize: fontSize.caption,
    lineHeight: fontSize.caption * lineHeight.normal,
    marginTop: spacing.xs,
  },
  caption: {
    fontFamily: fontFamily.pjsRegular,
    fontSize: fontSize.caption,
    lineHeight: fontSize.caption * lineHeight.normal,
    marginTop: spacing.xs,
  },
  suggestions: {
    marginTop: spacing.xs,
    gap: spacing.xxs,
  },
  suggestion: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: sizes.borderRadius.md,
    borderWidth: 1,
  },
  suggestionText: {
    fontFamily: fontFamily.pjsRegular,
    fontSize: fontSize.bodySmall,
    lineHeight: fontSize.bodySmall * lineHeight.normal,
  },
  clearText: {
    fontFamily: fontFamily.pjsRegular,
    fontSize: fontSize.body,
    lineHeight: fontSize.body * lineHeight.normal,
  },
  footer: {
    padding: spacing.lg,
    borderTopWidth: 1,
  },
  submitError: {
    fontFamily: fontFamily.pjsRegular,
    fontSize: fontSize.subhead,
    lineHeight: fontSize.subhead * lineHeight.normal,
    textAlign: "center",
    marginBottom: spacing.sm,
  },
});
