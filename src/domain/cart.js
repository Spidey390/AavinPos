export const MAX_CART_QUANTITY = 10000;

export const isCartQuantity = value => Number.isSafeInteger(value) && value >= 1 && value <= MAX_CART_QUANTITY;

export function setItemQuantity(items, id, quantity) {
  if (!isCartQuantity(quantity)) return items;
  return items.map(item => item.id === id ? { ...item, quantity } : item);
}
