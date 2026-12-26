import { supabase } from '../lib/supabase'
import { mapProduct } from '../lib/mappers'
import { deleteCloudinaryAsset, resolveProductImageUri } from './storage'
import { sanitizeSearchTerm } from './searchQuery'
import { randomUuid } from '../utils/uuid'
import { getSalePrice, roundMoney } from '../utils/currency'
import type { Product } from '../types/product'
import type { Category } from '../types/category'

/**
 * Every product column the client may read, i.e. all of them except cost_price.
 * `cost_price` is revoked at the column level for anon/authenticated (see migration
 * 20261006000000), and Postgres expands `select *` before checking privileges — so a
 * single `*` anywhere on this table fails the whole query with 42501, even when the
 * caller wants none of the forbidden column. Every direct read of `products` must use
 * this list instead of `*`. (The browse/search RPCs select explicit columns already.)
 */
export const PRODUCT_PUBLIC_COLUMNS =
  'id,name,company_name,generic_name,category_id,description,price,original_price,' +
  'discount_percent,stock,low_stock_threshold,unit,image_url,secondary_image_url,is_active,is_featured,created_at,updated_at,is_deleted'

const DEFAULT_PAGE_SIZE = 24
const MAX_PAGE_SIZE = 100

/** Filters shared by browse and search. */
export interface ProductListParams {
  categoryId?: string
  /** 'active' | 'inactive' | undefined for both. Admin-only. */
  status?: 'active' | 'inactive'
  /** 'in_stock' | 'low' | 'out' | undefined for both. Admin-only. */
  stock?: 'in_stock' | 'low' | 'out'
  limit?: number
}

export type ProductCursor = { createdAt: string; id: string } | null

export interface BrowseResult {
  data: Product[]
  /** Pass back as the next page's cursor. null when the last page was reached. */
  cursor: ProductCursor
  hasMore: boolean
}

export interface SearchResult {
  data: Product[]
  total: number
  hasMore: boolean
}

function mapRows(rows: unknown[] | null): Product[] {
  return (rows || [])
    .map((row) => mapProduct(row as unknown as Parameters<typeof mapProduct>[0]))
    // Soft-deleted rows stay in the database for order history but must not
    // appear in any list (admin or customer). The RPCs already exclude them;
    // this covers direct-table reads (e.g. the admin fallback below).
    .filter((p): p is Product => !!p && !p.isDeleted)
}

function toOptionalNumber(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') return undefined
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

function clampLimit(limit?: number): number {
  const parsed = toOptionalNumber(limit)
  if (parsed === undefined) return DEFAULT_PAGE_SIZE
  return Math.min(Math.max(Math.trunc(parsed), 1), MAX_PAGE_SIZE)
}

/**
 * Keyset-paged catalog browse. Constant cost at any page depth, and stable
 * ordering via (created_at, id) — unlike the OFFSET paging it replaces, rows can
 * never be skipped or repeated when two products share a created_at.
 *
 * Returns no total on purpose: counting would mean scanning the whole filtered
 * set on every page, which is the cost this endpoint exists to avoid.
 */
export async function browseProducts(
  params: ProductListParams & { cursor?: ProductCursor } = {},
  signal?: AbortSignal,
): Promise<BrowseResult> {
  const limit = clampLimit(params.limit)

  const request = supabase.rpc('browse_products', {
    p_category: params.categoryId ?? null,
    p_status: params.status ?? null,
    p_stock: params.stock ?? null,
    p_cursor_created_at: params.cursor?.createdAt ?? null,
    p_cursor_id: params.cursor?.id ?? null,
    p_limit: limit,
  })
  if (signal) request.abortSignal(signal)

  const { data, error } = await request

  if (error) throw error

  const rows = (data || []) as Record<string, unknown>[]
  const products = mapRows(rows)
  const hasMore = rows.length === limit && products.length > 0
  const last = rows[rows.length - 1]

  return {
    data: products,
    hasMore,
    cursor: hasMore && last
      ? { createdAt: String(last.created_at ?? ''), id: String(last.id ?? '') }
      : null,
  }
}

/**
 * Ranked search: exact name, then name prefix, then brand/generic prefix, then
 * trigram similarity for typo tolerance. The total arrives in the same response
 * via count(*) over (), so there is no second exact-count query per keystroke.
 */
export async function searchProductList(
  params: ProductListParams & { query: string; offset?: number },
  signal?: AbortSignal,
): Promise<SearchResult> {
  const term = sanitizeSearchTerm(params.query)
  const limit = clampLimit(params.limit)
  const offset = Math.max(toOptionalNumber(params.offset) ?? 0, 0)

  if (!term) return { data: [], total: 0, hasMore: false }

  const request = supabase.rpc('search_products', {
    p_query: term,
    p_category: params.categoryId ?? null,
    p_status: params.status ?? null,
    p_stock: params.stock ?? null,
    p_limit: limit,
    p_offset: offset,
  })
  if (signal) request.abortSignal(signal)

  const { data, error } = await request

  if (error) throw error

  const rows = (data || []) as Record<string, unknown>[]
  const total = toOptionalNumber(rows[0]?.total_count) ?? 0

  return {
    data: mapRows(rows),
    total,
    hasMore: offset + rows.length < total,
  }
}

/**
 * One entry point for every product list in the app: searches when there is a
 * term, browses with a keyset cursor otherwise. Replaces four different
 * hand-rolled ILIKE implementations plus two client-side filters.
 */
export async function listProducts(
  params: ProductListParams & { query?: string; cursor?: ProductCursor; offset?: number },
  signal?: AbortSignal,
): Promise<SearchResult & { cursor: ProductCursor }> {
  if (sanitizeSearchTerm(params.query)) {
    const result = await searchProductList(params as ProductListParams & { query: string }, signal)
    return { ...result, cursor: null }
  }
  const result = await browseProducts(params, signal)
  return { data: result.data, total: 0, hasMore: result.hasMore, cursor: result.cursor }
}

/** Quick-search convenience wrapper. Returns only the rows, never the total. */
export async function searchProducts(query: string, limit = 10): Promise<Product[]> {
  const { data } = await searchProductList({ query, limit })
  return data
}

export async function fetchProductById(productId: string): Promise<Product | null> {
  const { data, error } = await supabase
    .from('products')
    .select(`${PRODUCT_PUBLIC_COLUMNS},categories(name, slug)`)
    .eq('id', productId)
    .single()

  if (error) {
    if (error.code === 'PGRST116') return null
    throw error
  }

  const product = mapProduct(data as unknown as Parameters<typeof mapProduct>[0]) as Product | null
  // Cost is revoked at the column level for anon/authenticated, so it never arrives
  // in the row above — for anyone. Admins get it back through the allowlisted
  // definer RPC below; customers fail that call and keep `costPrice: undefined`,
  // exactly as before. Best-effort on purpose: a missing cost must never fail
  // a product view, and sending nothing on edit leaves the stored value alone.
  try {
    const { data: cost } = await supabase.rpc('admin_product_cost', { p_product_id: productId })
    if (product && typeof cost === 'number') product.costPrice = cost
  } catch {
    // Not an admin (or RPC unavailable): cost stays hidden. Nothing else changes.
  }
  // A soft-deleted product keeps its row for order history but no longer
  // exists as far as any UI is concerned.
  if (product?.isDeleted) return null
  return product
}

export async function fetchCategories(query?: string): Promise<Category[]> {
  let builder = supabase.from('categories').select('*').order('name').limit(200)
  const term = sanitizeSearchTerm(query)
  if (term) builder = builder.ilike('name', `%${term}%`)
  const { data, error } = await builder
  if (error) throw error
  return (data || []) as Category[]
}

// fetchManufacturers removed — manufacturers table no longer exists

/**
 * Distinct company names already in use on products, used to suggest companies
 * while the admin types in the product form. No separate companies table exists:
 * `products.company_name` is the source of truth, so a newly entered company is
 * automatically available for the next product without any extra write.
 *
 * Results are filtered server-side by a case-insensitive `company_name` match and
 * de-duplicated client-side (case-insensitive) so the same company saved under
 * different capitalisation appears once.
 */
export async function fetchCompanyNames(query?: string): Promise<string[]> {
  let builder = supabase
    .from('products')
    .select('company_name')
    .eq('is_deleted', false)
    .not('company_name', 'is', null)
    .neq('company_name', '')
    .order('company_name')
    .limit(200)

  const term = sanitizeSearchTerm(query)
  if (term) builder = builder.ilike('company_name', `%${term}%`)

  const { data, error } = await builder
  if (error) throw error

  const seen = new Set<string>()
  const names: string[] = []
  for (const row of (data || []) as Array<{ company_name: string }>) {
    const name = String(row.company_name ?? '').trim()
    if (!name) continue
    const key = name.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    names.push(name)
  }
  return names
}

export function slugify(text: string): string {
  return text
    .toLocaleLowerCase()
    .trim()
    // Bangla (and other non-Latin) category names are normal here; stripping
    // everything outside a-z produced an empty slug and made creation fail.
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/(^-|-$)/g, '')
}

/** Escape LIKE metacharacters so typed `%` / `_` match literally in `.ilike()`. */
function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&')
}

/** Postgres unique_violation. */
const UNIQUE_VIOLATION = '23505'

/**
 * Re-adding a category that already exists is a normal thing to do from the inline
 * "add" field on the product form, and the raw error is useless to an admin: it
 * arrives as `duplicate key value violates unique constraint` with no indication
 * of which row clashed.
 *
 * So on a unique violation the existing row is looked up and returned instead. The
 * caller cannot tell the difference, which is the point: the admin's intent was "I
 * want this category selected", and it now is.
 */
async function findExistingCategoryByName(
  name: string,
  column: 'slug' | 'name',
  value: string,
): Promise<Record<string, unknown> | null> {
  let query = supabase.from('categories').select('*')
  query =
    column === 'slug'
      ? query.eq('slug', value)
      : query.ilike('name', escapeLikePattern(name.trim()))
  const { data } = await query.maybeSingle()
  return (data as Record<string, unknown> | null) ?? null
}

/**
 * Case-insensitive category lookup. Returns the existing category or null.
 * Used by the product form to deduplicate categories before creation.
 */
export async function findCategoryByName(name: string): Promise<Category | null> {
  const term = name.trim().toLowerCase();
  if (!term) return null;
  const { data, error } = await supabase
    .from('categories')
    .select('*')
    .ilike('name', escapeLikePattern(name.trim()))
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return (data as Category) ?? null;
}

export async function createCategory(input: { name: string; description?: string }): Promise<Category> {
  const name = input.name.trim()
  const slug = slugify(name)
  if (!slug) throw new Error('Category name is required. Use at least one letter or number.')

  const { data, error } = await supabase
    .from('categories')
    .insert({ name, slug, description: input.description?.trim() || null })
    .select('*')
    .single()
  if (error) {
    // categories_slug_key is unique. A different name that slugifies to the same slug
    // ("Diabetes & Care" and "diabetes-care") lands here too, and returning the
    // other row would silently pick a category the admin did not ask for, so that
    // case is reported instead of resolved.
    if (error.code === UNIQUE_VIOLATION) {
      const sameName = await findExistingCategoryByName(name, 'name', '')
      if (sameName) return sameName as Category
      const clashing = await findExistingCategoryByName(name, 'slug', slug)
      throw new Error(
        clashing
          ? `"${clashing.name}" already covers that name. Pick it from the list, or rename it first.`
          : 'That category already exists. Pick it from the list instead.',
      )
    }
    throw error
  }
  return data as Category
}

// createManufacturer removed — manufacturers table no longer exists

export type CreateProductInput = {
  name: string
  companyName: string
  /**
   * Optional. The "same medicine, any brand" box was removed from the form, so a medicine
   * saved without one stores an empty string rather than failing — `generic_name` is
   * `not null`, and a field the owner was never shown is not a reason to refuse the save.
   */
  genericName?: string
  /** Optional since the nullable-columns migration: null stores no link. */
  categoryId: string | null
  description: string
  price: number
  stock: number
  /** Optional. The column defaults to `'pack'`. */
  unit?: string
  isActive: boolean
  /** Optional. The column defaults to 50 when omitted. */
  lowStockThreshold?: number
  /**
   * Optional. The form generates one up front so it can upload the product
   * image to `products/<id>` before the row exists; pass it through so the
   * image and the row agree.
   */
  id?: string
  originalPrice?: number | null
  discountPercent?: number | null
  costPrice?: number | null
  batchNumber?: string | null
  expiryDate?: string | null
  isFeatured?: boolean | null
  /** Images must already be uploaded. See uploadProductImage. */
  image?: string | null
  primaryImage?: string | null
  secondaryImage?: string | null
}

/**
 * Creates the product and its first stock batch in one transaction via the
 * create_product RPC. Before this, a failure on the inventory insert left a
 * product row with stock 0 and the form still on screen.
 *
 * Guards the inputs Postgres is strict about, so a normal form state can never come
 * back as an RPC 400:
 * - a discount and the price it comes off are a pair, which the check_discount
 *   trigger enforces; they are refused here with a message instead of arriving as a
 *   constraint violation.
 * - p_expiry_date is cast to date by PostgREST before the function runs, so a
 *   non-YYYY-MM-DD value is a 400 with no row written; it is validated here.
 */
export async function createProduct(input: CreateProductInput): Promise<Product> {
  const productId = input.id ?? randomUuid()

  const name = input.name?.trim()
  const companyName = input.companyName?.trim() ?? ''
  const genericName = input.genericName?.trim() ?? ''
  if (!name) throw new Error('Product name is required.')

  const rawPrice = Number(input.price)
  if (!Number.isFinite(rawPrice) || rawPrice < 0) throw new Error('Enter a valid price.')
  const price = roundMoney(rawPrice)

  // The pricing triple: `price` is what the customer hands over after the discount,
  // `originalPrice` is the figure the discount came off, `discountPercent` is the
  // percentage. The form derives all three from one customer price and one percentage, so
  // everything here is a check rather than a computation — the pairing is what the
  // `check_discount` trigger enforces, and the range is what the column holds. A 100%
  // discount is a free item, and the only way a price of 0 is meant to happen.
  const originalRaw = input.originalPrice ?? null
  const originalNumber = originalRaw != null ? Number(originalRaw) : null
  if (originalNumber != null && (!Number.isFinite(originalNumber) || originalNumber <= 0))
    throw new Error('Enter a valid original price.')
  const originalPrice = originalNumber != null ? roundMoney(originalNumber) : null
  const discountRaw = input.discountPercent ?? null
  const discountPercent = discountRaw != null ? Number(discountRaw) : 0
  if (!Number.isInteger(discountPercent) || discountPercent < 0 || discountPercent > 100)
    throw new Error('Discount must be a whole number from 0 to 100.')
  // Refused rather than coerced to zero: silently dropping a discount the owner typed is
  // worse than an error they can read. The form always sends the pair together.
  if (discountPercent > 0 && originalPrice == null)
    throw new Error('A discount needs the price it comes off.')
  if (price <= 0 && discountPercent !== 100) throw new Error('Enter a valid price.')
  if (originalPrice != null) {
    const expectedPrice = discountPercent > 0
      ? getSalePrice(originalPrice, discountPercent)
      : originalPrice
    if (price !== expectedPrice) {
      throw new Error('Final customer price does not match the regular price and discount.')
    }
    if (discountPercent > 0 && discountPercent < 100 && price === originalPrice) {
      throw new Error('This discount is too small to change the price at two-decimal precision.')
    }
  }

  // A product with no cost price is stored with no cost price.
  //
  // This used to invent one: `Math.round(price * 0.8 * 100) / 100`, on the reasoning that
  // pharmacies work on a 20% margin. So every product the owner had not personally priced
  // was given a cost that was never paid, and then `profit_since` — which sums
  // `price - cost_price` over delivered orders — reported that invention as money earned,
  // accurately, from a fabricated input. Migration 20260930010000 made an unpriced product
  // *excluded and named* in the earnings report; this line was quietly re-including every
  // one of them at the database boundary, one RPC call earlier.
  //
  // The product still saves. Not knowing what you paid for something is a normal state for
  // a shop, and refusing the save would be worse; the consequence is that the item shows
  // up in the report's `unpricedItems` list so the owner can fill it in, which is the whole
  // reason that field exists.
  const costInput = input.costPrice != null ? Number(input.costPrice) : NaN
  const costPrice = Number.isFinite(costInput) ? costInput : null
  // Against the price before the discount — the figure the form labels "customer price",
  // and the one the owner compares what they paid against. A discount is a choice; a cost
  // above that shelf price is a loss whatever the discount does to the final number.
  const shelfPrice = originalPrice ?? price
  if (costPrice !== null && (costPrice < 0 || costPrice > shelfPrice))
    throw new Error('Cost cannot exceed the customer price.')

  const stock = Number(input.stock ?? 0)
  if (!Number.isInteger(stock) || stock < 0) throw new Error('Enter a valid whole-number stock.')

  const lowStockThreshold = input.lowStockThreshold ?? 50
  if (!Number.isInteger(lowStockThreshold) || lowStockThreshold < 0)
    throw new Error('Low-stock warning must be a whole number of 0 or more.')

  const batchNumber = input.batchNumber?.trim() || null

  let expiryDate: string | null = null
  if (input.expiryDate) {
    const day = input.expiryDate.split('T')[0].trim()
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(day)))
      throw new Error('Expiry date must be YYYY-MM-DD (e.g. 2027-05-12).')
    expiryDate = day
  }

  const { error } = await supabase.rpc('create_product', {
    p_id: productId,
    p_name: name,
    p_company_name: companyName,
    p_generic_name: genericName,
    p_description: input.description ?? '',
    p_category_id: input.categoryId || null,
    p_price: price,
    p_original_price: originalPrice,
    p_discount_percent: discountPercent,
    p_cost_price: costPrice,
    p_unit: input.unit?.trim() || 'pack',
    p_image_url: input.primaryImage ?? input.image ?? null,
    p_secondary_image_url: input.secondaryImage ?? null,
    p_is_active: input.isActive,
    p_is_featured: input.isFeatured ?? false,
    p_initial_stock: stock,
    p_batch_number: batchNumber,
    p_expiry_date: expiryDate,
    p_low_stock_threshold: lowStockThreshold,
  })

  if (error) throw toFriendlyCreateError(error)

  const created = await fetchProductById(productId)
  if (!created) throw new Error('Product was created but could not be read back.')
  return created
}

/**
 * PostgREST RPC failures arrive as terse Postgres messages
 * ("discount_percent must be 0...", "invalid input syntax for type date",
 * "violates foreign key constraint", "not authorized"). Map the known ones to
 * something an admin can act on; pass everything else through.
 */
function toFriendlyCreateError(error: { message?: string; code?: string }): Error {
  const message = error.message ?? ''
  if (/discount_percent/i.test(message) && /check constraint/i.test(message))
    return new Error('The discount has to be a whole number from 1 to 100, or empty.')
  if (/invalid input syntax for type date/i.test(message))
    return new Error('Expiry date must be YYYY-MM-DD (e.g. 2027-05-12).')
  if (/violates foreign key constraint/i.test(message)) {
    if (/categor/i.test(message)) return new Error('That category no longer exists. Pick another one.')
    return new Error('A linked category no longer exists. Re-select it and try again.')
  }
  if (/not authorized|42501|permission denied|violates row-level/i.test(message))
    return new Error('Your account is not an admin. Sign in with an admin account to add products.')
  if (/duplicate key|already exists|23505/i.test(message))
    return new Error('That product already exists.')
  return error instanceof Error ? error : new Error(message || 'Could not save the product. Please try again.')
}

/**
 * Partial update.
 *
 * `undefined` means "leave unchanged"; `null` means "clear". That distinction is
 * what stops an edit from silently wiping cost_price / original_price /
 * discount_percent, which the previous version did whenever the form sent those
 * fields blank. The nullable columns are widened to accept `null` here for the
 * same reason — `Product` describes a read, and a read never has to clear
 * anything.
 */
export type ProductUpdate = Partial<
  Omit<
    Product,
    | 'id'
    | 'createdAt'
    | 'isDeleted'
    | 'originalPrice'
    | 'discountPercent'
    | 'costPrice'
    | 'batchNumber'
    | 'expiryDate'
    | 'primaryImage'
    | 'secondaryImage'
    | 'image'
    | 'categoryId'
  >
> & {
  categoryId?: string | null
  originalPrice?: number | null
  discountPercent?: number | null
  costPrice?: number | null
  batchNumber?: string | null
  expiryDate?: string | null
  primaryImage?: string | null
  secondaryImage?: string | null
  image?: string | null
}

export async function updateProduct(productId: string, input: ProductUpdate): Promise<Product> {
  const payload: Record<string, unknown> = {}

  if (input.name !== undefined) payload.name = input.name
  if (input.companyName !== undefined) payload.company_name = input.companyName
  if (input.genericName !== undefined) payload.generic_name = input.genericName
  // A cleared category arrives as null (and the mapper may represent a missing
  // one as ''). An empty string is not a uuid and makes the whole UPDATE fail.
  if (input.categoryId !== undefined) payload.category_id = input.categoryId || null
  if (input.description !== undefined) payload.description = input.description
  if (input.price !== undefined) payload.price = input.price
  if (input.unit !== undefined) payload.unit = input.unit
  if (input.isActive !== undefined) payload.is_active = input.isActive
  if (input.isFeatured !== undefined) payload.is_featured = input.isFeatured
  if (input.lowStockThreshold !== undefined) payload.low_stock_threshold = input.lowStockThreshold

  const pricingChanged =
    input.price !== undefined ||
    input.originalPrice !== undefined ||
    input.discountPercent !== undefined
  const needsCurrentProduct = pricingChanged || input.costPrice !== undefined
  const currentProduct = needsCurrentProduct ? await fetchProductById(productId) : null
  if (needsCurrentProduct && !currentProduct) throw new Error('Product not found.')

  let nextRegularPrice = currentProduct?.originalPrice ?? currentProduct?.price ?? null

  if (pricingChanged) {
    const current = currentProduct!
    const rawNextPrice = input.price !== undefined ? Number(input.price) : Number(current.price)
    if (!Number.isFinite(rawNextPrice) || rawNextPrice < 0) throw new Error('Enter a valid price.')
    const nextPrice = roundMoney(rawNextPrice)
    const originalRaw = input.originalPrice !== undefined
      ? input.originalPrice
      : current.originalPrice ?? null
    const nextOriginalPrice = originalRaw !== null ? roundMoney(Number(originalRaw)) : null
    const nextDiscountPercent = input.discountPercent !== undefined
      ? (input.discountPercent === null ? 0 : Number(input.discountPercent))
      : Number(current.discountPercent ?? 0)

    if (nextPrice <= 0 && nextDiscountPercent !== 100) {
      throw new Error('A zero-price item must have a regular price and a 100% discount.')
    }

    if (!Number.isInteger(nextDiscountPercent) || nextDiscountPercent < 0 || nextDiscountPercent > 100) {
      throw new Error('Discount must be a whole number from 0 to 100.')
    }
    if (nextOriginalPrice === null && nextDiscountPercent !== 0) {
      throw new Error('A discount needs the regular price it comes off.')
    }
    if (nextOriginalPrice !== null) {
      if (!Number.isFinite(nextOriginalPrice) || nextOriginalPrice <= 0) {
        throw new Error('Enter a valid regular price.')
      }
      const expectedPrice = nextDiscountPercent > 0
        ? getSalePrice(nextOriginalPrice, nextDiscountPercent)
        : nextOriginalPrice
      if (nextPrice !== expectedPrice) {
        throw new Error('Final customer price does not match the regular price and discount.')
      }
      if (nextDiscountPercent > 0 && nextDiscountPercent < 100 && nextPrice === nextOriginalPrice) {
        throw new Error('This discount is too small to change the price at two-decimal precision.')
      }
    }

    nextRegularPrice = nextOriginalPrice ?? nextPrice
    if (input.price !== undefined) payload.price = nextPrice
    if (input.originalPrice !== undefined) payload.original_price = nextOriginalPrice
    if (input.discountPercent !== undefined) payload.discount_percent = nextDiscountPercent
  }

  if (input.costPrice !== undefined) {
    const rawCost = input.costPrice === null ? null : Number(input.costPrice)
    if (rawCost !== null && (!Number.isFinite(rawCost) || rawCost < 0)) {
      throw new Error('Enter a valid purchase cost.')
    }
    const nextCost = rawCost === null ? null : roundMoney(rawCost)
    if (nextCost !== null && nextRegularPrice !== null && nextCost > nextRegularPrice) {
      throw new Error('Purchase cost cannot exceed the regular selling price.')
    }
    payload.cost_price = nextCost
  } else if (pricingChanged && currentProduct?.costPrice != null && currentProduct.costPrice > (nextRegularPrice ?? 0)) {
    throw new Error('Purchase cost cannot exceed the regular selling price.')
  }

  if (input.primaryImage !== undefined || input.image !== undefined) {
    payload.image_url = await resolveProductImageUri(input.primaryImage ?? input.image ?? null, productId, 'primary')
  }
  if (input.secondaryImage !== undefined) {
    payload.secondary_image_url = await resolveProductImageUri(input.secondaryImage ?? null, productId, 'secondary')
  }

  if (Object.keys(payload).length > 0) {
    const { error } = await supabase.from('products').update(payload).eq('id', productId)
    if (error) throw error
  }

  // Inventory is a separate ledger and `stock` is the sum of the batches, so a
  // change to the total has to be distributed rather than written to one
  // arbitrary row. An `undefined` stock means the admin only touched the batch or
  // expiry, and the quantities are then left exactly as they are.
  if (input.stock !== undefined || input.batchNumber !== undefined || input.expiryDate !== undefined) {
    const expiry = input.expiryDate ? input.expiryDate.split('T')[0] : null
    const batchNumber = input.batchNumber?.trim() || null

    if (batchNumber) {
      const { data: existing } = await supabase
        .from('inventory_items')
        .select('id, quantity')
        .eq('product_id', productId)
        .eq('batch_number', batchNumber)
        .maybeSingle()
      const qty = input.stock ?? (existing ? Number(existing.quantity) : 0)

      if (existing) {
        const patch: Record<string, unknown> = { quantity: qty }
        if (input.expiryDate !== undefined) patch.expiry_date = expiry
        const { error } = await supabase.from('inventory_items').update(patch).eq('id', existing.id)
        if (error) throw error
      } else if (input.stock !== undefined && qty > 0) {
        const { error } = await supabase
          .from('inventory_items')
          .insert({ product_id: productId, batch_number: batchNumber, quantity: qty, expiry_date: expiry })
        if (error) throw error
      }
    } else if (input.stock !== undefined) {
      // The entered number is the product total and batches are the ledger, so
      // the difference must be spread across the batches. Rewriting only the
      // oldest batch and clamping it at zero silently left the real total too
      // high whenever the requested total was below what the other batches
      // held — an oversell risk with no error shown to the admin.
      const { data: batches } = await supabase
        .from('inventory_items')
        .select('id, quantity')
        .eq('product_id', productId)
        .order('last_updated', { ascending: true })
      const target = Math.max(input.stock, 0)
      if (batches && batches.length > 0) {
        const quantities = batches.map((b) => Math.max(Number(b.quantity || 0), 0))
        const currentTotal = quantities.reduce((s, q) => s + q, 0)
        let delta = target - currentTotal

        // Reductions consume the oldest batches first (matching FIFO sales);
        // increases go to the oldest batch so no batch number is invented here.
        for (let i = 0; i < batches.length && delta !== 0; i += 1) {
          if (delta < 0) {
            const cut = Math.min(quantities[i], -delta)
            quantities[i] -= cut
            delta += cut
          } else if (i === 0) {
            quantities[i] += delta
            delta = 0
          }
        }

        for (let i = 0; i < batches.length; i += 1) {
          const previous = Math.max(Number(batches[i].quantity || 0), 0)
          if (quantities[i] === previous && !(i === 0 && input.expiryDate !== undefined)) continue
          const patch: Record<string, unknown> = { quantity: quantities[i] }
          if (i === 0 && input.expiryDate !== undefined) patch.expiry_date = expiry
          const { error } = await supabase.from('inventory_items').update(patch).eq('id', batches[i].id)
          if (error) throw error
        }

        // Defensive: batches could have been removed between the read and the
        // writes. Store any remaining shortfall under a DB-generated number.
        if (delta > 0) {
          const { error } = await supabase.from('inventory_items').insert({
            product_id: productId,
            quantity: delta,
            expiry_date: expiry,
          })
          if (error) throw error
        }
      } else if (target > 0) {
        // `batch_number` is deliberately absent. The column carries a default that
        // generates the short identifier in the database — the same function
        // `create_product` calls — so formatting one here would be a second copy of a
        // format the backend owns. There is no client-side batch generator left.
        const { error } = await supabase.from('inventory_items').insert({
          product_id: productId,
          quantity: input.stock,
          expiry_date: expiry,
        })
        if (error) throw error
      }
    } else if (input.expiryDate !== undefined) {
      // Only the expiry changed: apply it to the oldest batch rather than
      // creating a zero-quantity row for a batch number that was never given.
      const { data: oldest } = await supabase
        .from('inventory_items')
        .select('id')
        .eq('product_id', productId)
        .order('last_updated', { ascending: true })
        .limit(1)
        .maybeSingle()
      if (oldest) {
        const { error } = await supabase
          .from('inventory_items')
          .update({ expiry_date: expiry })
          .eq('id', oldest.id)
        if (error) throw error
      }
    }
  }

  const updated = await fetchProductById(productId)
  if (!updated) throw new Error('Product was updated but could not be read back.')
  return updated
}

/**
 * Shown when a write affected no rows.
 *
 * PostgREST answers a DELETE or UPDATE that matched nothing with 200 and an empty array,
 * not with an error — and RLS filtering the row out looks exactly like that. The screen
 * would otherwise navigate away as though the action succeeded while the row sat there
 * unchanged, which reads to the admin as "I pressed it and nothing happened". Throwing
 * keeps the dialog open and puts a reason on screen instead.
 */
const noRowsMessage = (action: string) =>
  `Could not ${action} — this session does not have permission to change it. Sign out and back in as an administrator, then try again.`

export async function deleteProduct(productId: string): Promise<void> {
  // Soft delete if referenced by orders — preserve history (PM-01). The row
  // stays, but is_deleted hides it from admin and customer lists alike.
  const { data: ref, error: refError } = await supabase.from('order_items').select('id').eq('product_id', productId).limit(1)
  if (refError) throw refError
  if (ref && ref.length > 0) {
    // `.select()` asks PostgREST for the affected rows, so a policy that filtered this
    // one out comes back as `[]` rather than as a silent success.
    const { data: deactivated, error } = await supabase
      .from('products')
      .update({ is_active: false, is_deleted: true })
      .eq('id', productId)
      .select('id')
    if (error) throw error
    if (!deactivated?.length) throw new Error(noRowsMessage('deactivate this product'))
    return
  }
  const { error: invError } = await supabase.from('inventory_items').delete().eq('product_id', productId)
  if (invError) throw invError
  const { data: deleted, error } = await supabase.from('products').delete().eq('id', productId).select('id')
  if (error) throw error
  // A DELETE that matched no rows is not an error to PostgREST — it answers 200 with an
  // empty array. Without this check a session RLS does not treat as an administrator gets
  // "success", navigates back to the list, and the product is still there: the exact
  // "I pressed delete and nothing happened" failure. Fail loudly instead.
  if (!deleted?.length) throw new Error(noRowsMessage('delete this product'))
  // Only now that the row is gone: a hard-deleted product must not keep its
  // images in Cloudinary.
  await deleteCloudinaryAsset({ scope: 'product', productId })
}

export async function deactivateProduct(productId: string): Promise<void> {
  const { data, error } = await supabase
    .from('products')
    .update({ is_active: false })
    .eq('id', productId)
    .select('id')
  if (error) throw error
  // Same silent no-op as delete: a policy that hides the row yields [] with no error, so
  // the toggle would appear to flip and then read back unchanged.
  if (!data?.length) throw new Error(noRowsMessage('deactivate this product'))
}

export async function activateProduct(productId: string): Promise<void> {
  const { data, error } = await supabase.from('products').update({ is_active: true }).eq('id', productId).select('id')
  if (error) throw error
  if (!data?.length) throw new Error(noRowsMessage('activate this product'))
}

export async function fetchProductInventory(productId: string): Promise<{ id: string; batchNumber: string; quantity: number; status: string; expiryDate?: string }[]> {
  const { data, error } = await supabase.from('inventory_items').select('id, batch_number, quantity, status, expiry_date').eq('product_id', productId).order('expiry_date', { ascending: true })
  if (error) throw error
  return (data || []).map((row: Record<string, unknown>) => ({
    id: String(row.id),
    batchNumber: String(row.batch_number ?? ''),
    quantity: Number(row.quantity ?? 0),
    status: String(row.status ?? ''),
    expiryDate: (row.expiry_date ?? undefined) as string | undefined,
  }))
}
