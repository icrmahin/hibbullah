import { supabase } from '../lib/supabase'
import type { CartItem, CartSummary } from '../types/cart'
import type { Product } from '../types/product'
import { lowestDeliveryFee } from '../utils/deliveryFee'
import { summarizeBasket } from '../utils/currency'
import { PRODUCT_PUBLIC_COLUMNS } from './products'

interface DbProduct {
  id: string
  name: string
  company_name: string
  generic_name: string
  category_id: string
  description: string
  price: number
  original_price?: number
  discount_percent?: number
  stock: number
  low_stock_threshold?: number
  unit: string
  image_url?: string
  secondary_image_url?: string
  is_active: boolean
  is_deleted?: boolean | null
  is_featured?: boolean
  batch_number?: string
  expiry_date?: string
  created_at: string
  updated_at: string
}

function mapDbProductToProduct(db: DbProduct): Product {
  return {
    id: db.id,
    name: db.name,
    companyName: db.company_name,
    genericName: db.generic_name,
    categoryId: db.category_id,
    description: db.description,
    price: db.price,
    originalPrice: db.original_price,
    discountPercent: db.discount_percent,
    stock: db.stock,
    lowStockThreshold: Number(db.low_stock_threshold ?? 50),
    unit: db.unit,
    image: db.image_url,
    primaryImage: db.image_url,
    secondaryImage: db.secondary_image_url,
    isActive: db.is_active,
    isDeleted: Boolean(db.is_deleted ?? false),
    isFeatured: db.is_featured,
    batchNumber: db.batch_number,
    expiryDate: db.expiry_date,
    createdAt: db.created_at,
  }
}

export interface CartItemWithProduct extends CartItem {
  product: Product
}

export async function fetchCart(userId: string): Promise<{ items: CartItemWithProduct[]; summary: CartSummary }> {
  const { data, error } = await supabase
    .from('cart_items')
    .select(`
      *,
      products(${PRODUCT_PUBLIC_COLUMNS})
    `)
    .eq('user_id', userId)

  if (error) throw error

  // RLS hides inactive and soft-deleted products from customers, so the
  // many-to-one embed comes back null once an item sells out or is removed.
  // Mapping that null threw and replaced the whole cart with an error.
  const items: CartItemWithProduct[] = []
  for (const item of (data || []) as (Record<string, unknown> & { products?: DbProduct | null })[]) {
    const embedded = item.products
    if (!embedded || !embedded.id) continue
    items.push({ ...item, product: mapDbProductToProduct(embedded) } as CartItemWithProduct)
  }

  // Use the same gross subtotal, savings, delivery and payable total as the live cart.
  const summary = summarizeBasket(
    items.map((item) => ({
      price: item.product.price,
      originalPrice: item.product.originalPrice,
      discountPercent: item.product.discountPercent,
      quantity: item.quantity,
    })),
    lowestDeliveryFee(),
  )

  return {
    items,
    summary,
  }
}

export async function addToCart(userId: string, productId: string, quantity = 1): Promise<void> {
  const { data: product, error: productError } = await supabase
    .from("products")
    .select("stock, is_active, is_deleted")
    .eq("id", productId)
    .single();
  if (productError || !product || !product.is_active || product.is_deleted) throw new Error("This medicine is no longer available.");

  const { data: existing, error: existingError } = await supabase
    .from("cart_items")
    .select("id, quantity")
    .eq("user_id", userId)
    .eq("product_id", productId)
    .maybeSingle();
  if (existingError) throw existingError;

  const nextQuantity = Number(existing?.quantity ?? 0) + quantity;
  if (!Number.isInteger(quantity) || quantity < 1) throw new Error("Enter a valid quantity.");
  if (nextQuantity > Number(product.stock ?? 0)) {
    throw new Error(`Only ${Number(product.stock ?? 0)} unit(s) are currently available.`);
  }

  if (existing) {
    const { error } = await supabase.from("cart_items")
      .update({ quantity: nextQuantity, updated_at: new Date().toISOString() })
      .eq("id", existing.id);
    if (error) throw error;
  } else {
    const { error } = await supabase.from("cart_items")
      .insert({ user_id: userId, product_id: productId, quantity });
    if (error) throw error;
  }
}

export async function updateCartItemQuantity(userId: string, itemId: string, quantity: number): Promise<void> {
  if (quantity <= 0) { await removeFromCart(userId, itemId); return; }
  const { data: item, error: itemError } = await supabase
    .from("cart_items").select("product_id").eq("id", itemId).eq("user_id", userId).single();
  if (itemError || !item) throw new Error("This cart item is no longer available.");
  const { data: product, error: productError } = await supabase
    .from("products").select("stock, is_active, is_deleted").eq("id", item.product_id).single();
  if (productError || !product || !product.is_active || product.is_deleted) throw new Error("This medicine is no longer available.");
  if (!Number.isInteger(quantity) || quantity > Number(product.stock ?? 0)) {
    throw new Error(`Only ${Number(product.stock ?? 0)} unit(s) are currently available.`);
  }
  const { error } = await supabase.from("cart_items")
    .update({ quantity, updated_at: new Date().toISOString() })
    .eq("id", itemId).eq("user_id", userId);
  if (error) throw error;
}

export async function removeFromCart(userId: string, itemId: string): Promise<void> {
  const { error } = await supabase
    .from('cart_items')
    .delete()
    .eq('id', itemId)
    .eq('user_id', userId)
  if (error) throw error
}

export async function clearCart(userId: string): Promise<void> {
  const { error } = await supabase
    .from('cart_items')
    .delete()
    .eq('user_id', userId)
  if (error) throw error
}