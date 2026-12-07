import { describe, expect, it, vi, beforeEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

const auth = vi.hoisted(() => ({ isAuthenticated: false }));
vi.mock('./AuthContext', () => ({ useAuth: () => auth }));

const cart = vi.hoisted(() => ({
  getCart: vi.fn(),
  addOrUpdateItem: vi.fn(async () => ({ items: [] })),
  removeItem: vi.fn(async () => ({ items: [] })),
}));
vi.mock('@/services/cart', () => ({ cartService: cart }));
vi.mock('@/services/product', () => ({
  productService: { getProductById: vi.fn(async () => { throw new Error('offline'); }) },
}));

import { CartProvider, useCart, cartLineKey, type Product } from './CartContext';

const product = (over: Partial<Product> = {}): Product =>
  ({ id: 'p1', name: 'Bell', price: 1000, image: '', category: '', weight: '10 g', purity: '925', description: '', inStock: true, ...over }) as Product;

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>
    <CartProvider>{children}</CartProvider>
  </QueryClientProvider>
);

describe('CartProvider', () => {
  beforeEach(() => {
    localStorage.clear();
    auth.isAuthenticated = false;
    vi.clearAllMocks();
  });

  it('keeps two sizes of one product as two lines (like the app)', () => {
    const { result } = renderHook(() => useCart(), { wrapper });
    act(() => result.current.addToCart(product({ weight: '10 g', price: 1000 }), 2));
    act(() => result.current.addToCart(product({ weight: '20 g', price: 2000 })));
    act(() => result.current.addToCart(product({ weight: '10 g', price: 1000 })));

    expect(result.current.items.map((i) => [i.weight, i.quantity])).toEqual([['10 g', 3], ['20 g', 1]]);
    expect(result.current.totalPrice).toBe(5000);

    act(() => result.current.updateQuantity(cartLineKey({ id: 'p1', weight: '20 g' }), 0));
    expect(result.current.items).toHaveLength(1);
  });

  it('signed in: mirrors the summed quantity per product and restores a server-only product', async () => {
    auth.isAuthenticated = true;
    localStorage.setItem('kv-silver-cart', JSON.stringify([
      { ...product({ weight: '10 g' }), quantity: 1 },
      { ...product({ weight: '20 g' }), quantity: 2 },
    ]));
    cart.getCart.mockResolvedValue({
      items: [
        { productId: { _id: 'p1', name: 'Bell', price: 1000, weight: 10 }, quantity: 3 },
        { productId: { _id: 'p9', name: 'Lamp', price: 500, weight: 25 }, quantity: 1 },
      ],
    });

    const { result } = renderHook(() => useCart(), { wrapper });

    await waitFor(() => expect(result.current.items).toHaveLength(3));
    expect(cart.addOrUpdateItem).toHaveBeenCalledWith('p1', 3);
    expect(result.current.items.map((i) => [i.id, i.weight, i.quantity])).toEqual([
      ['p1', '10 g', 1],
      ['p1', '20 g', 2],
      ['p9', '25g', 1],
    ]);
  });
});
