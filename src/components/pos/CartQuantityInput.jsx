import React, { useEffect, useState } from 'react';
import { isCartQuantity, MAX_CART_QUANTITY } from '../../domain/cart';

export default function CartQuantityInput({ quantity, name, disabled, onChange }) {
  const [text, setText] = useState(String(quantity));
  useEffect(() => { setText(String(quantity)); }, [quantity]);

  return <input
    type="text" inputMode="numeric" pattern="[0-9]*" maxLength={String(MAX_CART_QUANTITY).length}
    aria-label={`Quantity for ${name}`} title={`Quantity (1–${MAX_CART_QUANTITY})`}
    autoComplete="off" disabled={disabled} value={text}
    onFocus={event => event.target.select()}
    onChange={event => {
      const value = event.target.value;
      // Allow clearing while replacing a value, without putting an empty quantity in the cart.
      if (value === '') { setText(''); return; }
      if (!/^[0-9]+$/.test(value) || !isCartQuantity(Number(value))) return;
      setText(value);
      onChange(Number(value));
    }}
    onBlur={() => setText(String(quantity))}
    onKeyDown={event => {
      if (event.key === 'Enter' || event.key === 'Escape') {
        event.preventDefault();
        event.currentTarget.blur();
      }
    }}
    style={{ width: `${Math.max(2, text.length)}ch` }}
    className="min-h-7 min-w-[24px] rounded bg-transparent px-0.5 text-center font-mono text-xs font-bold text-white outline-none focus:bg-[#1f2738] focus:ring-1 focus:ring-orange-400 disabled:opacity-60"
  />;
}
