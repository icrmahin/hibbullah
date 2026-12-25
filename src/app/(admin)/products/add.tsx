import { useState } from "react";
import { router } from "expo-router";
import { goBack } from "@/utils/navigation";
import Screen from "../../../components/common/Screen";
import ScreenHeader from "../../../components/common/ScreenHeader";
import ProductForm from "../../../components/admin/ProductForm";
import { createProduct } from "../../../services/products";
import { uploadProductImage } from "../../../services/storage";

/** One level deep: the catalog, when there is nothing to pop. */
const onBack = () => goBack("/(admin)/products");

export default function AdminAddProductScreen() {
  return (
    <Screen
      header={
        <ScreenHeader
          title="Add medicine"
          subtitle="New item for the shop"
          onBack={onBack}
        />
      }
    >
      <ProductForm
        onUploadImage={(localUri, slot, productId) => uploadProductImage(localUri, productId, slot)}
        submitLabel="Save medicine"
        onSubmit={async (input) => {
          // The form requires a stock value when creating (it is optional only
          // on edit, where untouched means "leave unchanged"), so a missing
          // one here is a form bug, not a zero to invent.
          if (input.stock === undefined)
            throw new Error("Write how many you have.");
          await createProduct({ ...input, stock: input.stock });
          router.replace("/(admin)/products");
        }}
      />
    </Screen>
  );
}
