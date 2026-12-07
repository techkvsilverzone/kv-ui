import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from './AuthContext';
import type { ApiCartItem } from '@/services/cart';
import { cartService } from '@/services/cart';
import { pricingConfigService, DEFAULT_PRICING_CONFIG } from '@/services/pricingConfig';
import { normalizeImageSrc } from '@/lib/image';
import { productService } from '@/services/product';
import { computeProductPricing, parseGrams } from '@/lib/pricing';
import { toast } from '@/hooks/use-toast';

/** The cart on screen (this device) stays right; only the account copy failed, so say exactly that. */
const cartSyncFailed = (what: string, error: unknown) => {
  console.error(what, error);
  toast({
    variant: 'destructive',
    title: "Couldn't update the cart in your account",
    description: `${error instanceof Error && error.message ? `${error.message} ` : ''}Your cart on this device is unchanged.`,
  });
};

/**
 * A size/weight variant of a product (think dress sizes S–XXL).
 * `label` is a free-text size name; `weight` will drive the total calculation;
 * `height`/`breadth` are display-only, for customer understanding.
 */
export interface ProductVariant {
  label: string;
  weight: string;
  height?: string;
  breadth?: string;
}

/** Whether a charge is expressed as a percentage of value or a flat rupee amount. */
export type ChargeType = 'percentage' | 'amount';

/** A configurable per-product charge (making charge / wastage). */
export interface ProductCharge {
  type: ChargeType;
  value: number;
}

export interface Product {
  id: string;
  name: string;
  price: number;
  originalPrice?: number;
  /** Primary image (first of `images`); kept for backward compatibility. */
  image: string;
  /** All product images (normalized srcs), ordered. Empty/absent ⇒ use `image` only. */
  images?: string[];
  category: string;
  /** Only set for categories with children (currently Jewellery: Mens/Womens/Kids). */
  subcategory?: string;
  /** Optional free-text tags, also usable in shop filters. */
  tags?: string[];
  /** Free-text spec field (e.g. metal/purity blend) — distinct from `category`. */
  material?: string;
  weight: string;
  purity: string;
  description: string;
  inStock: boolean;
  isNew?: boolean;
  isSale?: boolean;
  isGiftVoucher?: boolean;
  /** Set for gift-voucher line items so the server can price them authoritatively. */
  giftVoucherId?: string;
  /** Remaining units (server-provided). */
  stockAvailable?: number;
  /** Numeric weight in grams (server-provided), used for the live price breakdown. */
  weightInGrams?: number;
  /** Optional size/weight variants (e.g. S–XXL), each with its own weight/height/breadth. */
  variants?: ProductVariant[];
  /** When true, the product is sold at a fixed price (no dynamic metal-rate calculation). */
  isFixedPrice?: boolean;
  /** Admin-configured making charge (percentage or flat amount). Feeds the price calc (next phase). */
  makingCharge?: ProductCharge;
  /** Admin-configured wastage (percentage or flat amount). Feeds the price calc (next phase). */
  wastage?: ProductCharge;
  /** The admin's listed price — the static fallback in the server's pricing. */
  listedPrice?: number;
  /** Legacy making-charge fields; null/undefined = not set. */
  makingCharges?: number | null;
  makingChargePercent?: number | null;
  makingChargePerGram?: number | null;
  /** Server-computed price breakdown for display. */
  pricing?: {
    metalValue?: number;
    makingCharge?: number;
    ratePerGram?: number | null;
    purityFraction?: number;
    basis?: string;
  };
}

export interface CartItem extends Product {
  quantity: number;
}

interface CartContextType {
  items: CartItem[];
  addToCart: (product: Product, quantity?: number) => void;
  /** Both take the line key (`cartLineKey`): one product in two sizes is two lines. */
  removeFromCart: (lineKey: string) => void;
  updateQuantity: (lineKey: string, quantity: number) => void;
  clearCart: () => void;
  isCartSyncing: boolean;
  isItemUpdating: (productId: string) => boolean;
  totalItems: number;
  /** Pre-GST subtotal of all line items. */
  totalPrice: number;
  /** Pre-GST subtotal of GST-taxable items only (excludes tax-inclusive gift vouchers). */
  taxableTotal: number;
  taxAmount: number;
  totalWithTax: number;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

const CART_STORAGE_KEY = 'kv-silver-cart';

/** A cart line is a product at one size (weight), like the app's `productId::variantWeight`. */
export const cartLineKey = (item: Pick<CartItem, 'id' | 'weight'>) => `${item.id}::${item.weight ?? ''}`;

/** The server cart keys lines by product alone, so sizes are summed before syncing. */
const productQuantity = (items: CartItem[], productId: string) =>
  items.filter((i) => i.id === productId).reduce((sum, i) => sum + i.quantity, 0);

const getStoredCart = (): CartItem[] => {
  try {
    const saved = localStorage.getItem(CART_STORAGE_KEY);
    if (!saved) {
      return [];
    }

    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.map((item) => ({
      ...item,
      image: normalizeImageSrc(item?.image || ''),
    }));
  } catch (error) {
    console.warn('Invalid cart data found in localStorage, resetting cart.', error);
    localStorage.removeItem(CART_STORAGE_KEY);
    return [];
  }
};

const toItemMap = (items: CartItem[]) =>
  items.reduce<Record<string, CartItem>>((acc, item) => {
    acc[item.id] = item;
    return acc;
  }, {});

const mapServerCartItem = (item: ApiCartItem, fallbackMap: Record<string, CartItem>): CartItem | null => {
  const productRef = item.productId || item.product || {};
  const id = String(productRef._id || productRef.id || '');

  if (!id) {
    return null;
  }

  const fallback = fallbackMap[id];

  return {
    id,
    name: productRef.name || fallback?.name || 'Product',
    price: Number(productRef.price ?? fallback?.price ?? 0),
    image: normalizeImageSrc(productRef.image || fallback?.image || ''),
    category: productRef.category || fallback?.category || '',
    weight: fallback?.weight || (productRef.weight != null ? `${productRef.weight}g` : ''),
    purity: productRef.purity || fallback?.purity || '',
    description: productRef.description || fallback?.description || '',
    inStock: productRef.inStock ?? fallback?.inStock ?? true,
    isNew: fallback?.isNew,
    isSale: fallback?.isSale,
    originalPrice: fallback?.originalPrice,
    quantity: item.quantity,
  };
};


/**
 * Re-prices cart lines against the current catalogue with the server's formula (at
 * each line's chosen weight), so the cart shows what checkout charges. A signed-in
 * cart comes back with raw listed prices; a stored guest cart keeps add-time prices.
 * Vouchers and lines whose product can't be fetched are left as they are.
 */
export const repriceCartItems = async (items: CartItem[]): Promise<CartItem[]> => {
  const ids = [...new Set(items.filter((i) => !i.isGiftVoucher).map((i) => i.id))];
  if (ids.length === 0) return items;
  const fresh = new Map<string, Product>();
  await Promise.all(
    ids.map(async (id) => {
      try {
        fresh.set(id, await productService.getProductById(id));
      } catch {
        /* keep the stored line */
      }
    }),
  );
  return items.map((item) => {
    const p = fresh.get(item.id);
    if (!p || item.isGiftVoucher) return item;
    const price = computeProductPricing(p, [], parseGrams(item.weight) ?? undefined).preGstPrice;
    return { ...item, price, inStock: p.inStock, stockAvailable: p.stockAvailable };
  });
};

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated } = useAuth();
  const [items, setItems] = useState<CartItem[]>(() => getStoredCart());
  const [isCartSyncing, setIsCartSyncing] = useState(false);
  const [pendingProductIds, setPendingProductIds] = useState<string[]>([]);

  const setItemPending = (productId: string, pending: boolean) => {
    setPendingProductIds((prevIds) => {
      if (pending) {
        return prevIds.includes(productId) ? prevIds : [...prevIds, productId];
      }

      return prevIds.filter((id) => id !== productId);
    });
  };

  // This device's cart is the source of truth (as in the app): the server cart can't hold a
  // chosen size, so a signed-in cart is kept here too and only mirrored to the server.
  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch (error) {
      console.warn('Failed to persist cart in localStorage.', error);
    }
  }, [items]);

  /** Mirror one product's summed quantity to the server cart (signed in, not vouchers). */
  const syncProduct = (nextItems: CartItem[], productId: string) => {
    if (!isAuthenticated || nextItems.some((i) => i.id === productId && i.isGiftVoucher)) return;
    const total = productQuantity(nextItems, productId);
    setItemPending(productId, true);
    const request = total > 0 ? cartService.addOrUpdateItem(productId, total) : cartService.removeItem(productId);
    void request
      .catch((error) => cartSyncFailed('Failed to update cart', error))
      .finally(() => setItemPending(productId, false));
  };

  const wasAuthenticated = useRef(isAuthenticated);
  useEffect(() => {
    const signedOut = wasAuthenticated.current && !isAuthenticated;
    wasAuthenticated.current = isAuthenticated;
    const syncCart = async () => {
      if (!isAuthenticated) {
        // Signing out leaves nothing behind on a shared device; the account copy stays on the server.
        if (signedOut) localStorage.removeItem(CART_STORAGE_KEY);
        const stored = getStoredCart();
        setItems(stored);
        setIsCartSyncing(false);
        if (stored.length > 0) setItems(await repriceCartItems(stored));
        return;
      }

      setIsCartSyncing(true);
      const localItems = getStoredCart();
      const fallbackMap = toItemMap(localItems);

      try {
        // Copy this device's lines up (sizes summed per product), then add any product that is
        // only in the account's server cart (e.g. added on another device) at its base size.
        const productIds = [...new Set(localItems.filter((i) => !i.isGiftVoucher).map((i) => i.id))];
        await Promise.all(productIds.map((id) => cartService.addOrUpdateItem(id, productQuantity(localItems, id))));

        const serverCart = await cartService.getCart();
        const remoteOnly = (serverCart.items || [])
          .map((cartItem) => mapServerCartItem(cartItem, fallbackMap))
          .filter((cartItem): cartItem is CartItem => cartItem !== null && !fallbackMap[cartItem.id]);
        const merged = [...localItems, ...remoteOnly];

        setItems(merged);
        setItems(await repriceCartItems(merged));
      } catch (error) {
        cartSyncFailed('Failed to sync cart', error);
      } finally {
        setIsCartSyncing(false);
      }
    };

    void syncCart();
  }, [isAuthenticated]);

  const addToCart = (product: Product, quantity = 1) => {
    const key = cartLineKey(product);
    const exists = items.some((item) => cartLineKey(item) === key);
    const next = exists
      ? items.map((item) => (cartLineKey(item) === key ? { ...item, quantity: item.quantity + quantity } : item))
      : [...items, { ...product, quantity }];
    setItems(next);
    syncProduct(next, product.id);
  };

  const removeFromCart = (lineKey: string) => {
    const line = items.find((item) => cartLineKey(item) === lineKey);
    if (!line) return;
    const next = items.filter((item) => cartLineKey(item) !== lineKey);
    setItems(next);
    syncProduct(next, line.id);
  };

  const updateQuantity = (lineKey: string, quantity: number) => {
    if (quantity <= 0) {
      removeFromCart(lineKey);
      return;
    }
    const line = items.find((item) => cartLineKey(item) === lineKey);
    if (!line) return;
    const next = items.map((item) => (cartLineKey(item) === lineKey ? { ...item, quantity } : item));
    setItems(next);
    syncProduct(next, line.id);
  };

  const clearCart = () => {
    const existingItems = [...items];
    setItems([]);

    if (isAuthenticated && existingItems.length > 0) {
      const productIds = [...new Set(existingItems.map((item) => item.id))];
      productIds.forEach((id) => setItemPending(id, true));
      void Promise.all(
        productIds.map((id) =>
          cartService
            .removeItem(id)
            .catch(() => undefined)
            .finally(() => setItemPending(id, false)),
        ),
      ).catch((error) => {
        console.error('Failed to clear cart', error);
      });
    }
  };

  const isItemUpdating = (productId: string) => pendingProductIds.includes(productId);

  const { data: pricingConfig = DEFAULT_PRICING_CONFIG } = useQuery({
    queryKey: ['pricing-config'],
    queryFn: pricingConfigService.getPricingConfig,
    staleTime: 10 * 60_000,
  });

  const totalItems = items.reduce((sum, item) => sum + item.quantity, 0);
  // Line prices are pre-GST (silver rate × weight + making + wastage, or a fixed price).
  const totalPrice = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  // GST (from pricing-config) applies to non-gift-voucher items; gift vouchers are tax-inclusive.
  // Display only — the server computes the authoritative total at checkout.
  const taxableTotal = items.reduce(
    (sum, item) => (item.isGiftVoucher ? sum : sum + item.price * item.quantity),
    0,
  );
  const taxAmount = taxableTotal * (pricingConfig.gstPercent / 100);
  const totalWithTax = totalPrice + taxAmount;

  return (
    <CartContext.Provider
      value={{
        items,
        addToCart,
        removeFromCart,
        updateQuantity,
        clearCart,
        isCartSyncing,
        isItemUpdating,
        totalItems,
        totalPrice,
        taxableTotal,
        taxAmount,
        totalWithTax,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (context === undefined) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
};
