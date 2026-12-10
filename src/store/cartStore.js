import { create } from 'zustand';

const buildCartKey = (menuItemId, optionIds = [], note = '') => {
  const sortedOpts = [...(optionIds || [])].map(Number).sort((a, b) => a - b).join('-');
  return `${menuItemId}__${sortedOpts}__${String(note || '').trim()}`;
};

export const useCartStore = create((set, get) => ({
  items: [],
  addItem: (item) => set((state) => {
    const optIds = item.selectedOptionValueIds || [];
    const cartKey = buildCartKey(item.menuItemId, optIds, item.note);

    if (!item.isWeightBased) {
      const existing = state.items.find((i) => i.cartKey === cartKey);
      if (existing) {
        return {
          items: state.items.map((i) =>
            i.cartKey === cartKey
              ? { ...i, quantity: i.quantity + (item.quantity || 1) }
              : i
          ),
        };
      }
    }

    const basePrice = parseFloat(item.basePrice ?? item.finalPrice ?? 0);
    const optionsTotalPrice = parseFloat(item.optionsTotalPrice ?? 0);
    const finalPrice = parseFloat(item.finalPrice ?? (basePrice + optionsTotalPrice));

    return {
      items: [
        ...state.items,
        {
          ...item,
          basePrice,
          optionsTotalPrice,
          finalPrice,
          selectedOptionValueIds: optIds,
          selectedOptions: item.selectedOptions || [],
          optionsText: item.optionsText || '',
          quantity: item.quantity || 1,
          cartKey,
          cartId: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        },
      ],
    };
  }),
  removeItem: (cartId) => set((state) => ({
    items: state.items.filter((i) => i.cartId !== cartId && i.menuItemId !== cartId),
  })),
  updateQuantity: (cartId, delta) => set((state) => ({
    items: state.items.map((i) => {
      if (i.cartId === cartId || i.menuItemId === cartId) {
        const newQty = Math.max(1, i.quantity + delta);
        return { ...i, quantity: newQty };
      }
      return i;
    }),
  })),
  clearCart: () => set({ items: [] }),
  getCartTotal: () => {
    const items = get().items;
    return items.reduce((total, item) => total + (item.finalPrice * item.quantity), 0);
  },
}));
