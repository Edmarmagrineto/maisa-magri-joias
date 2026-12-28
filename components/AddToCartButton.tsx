'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useCart } from '@/components/CartProvider';
import type { Product } from '@/lib/types';

export default function AddToCartButton({ product }: { product: Product }) {
  const { addItem } = useCart();
  const router = useRouter();
  const [added, setAdded] = useState(false);
  const outOfStock = product.stock <= 0;
  const sizes = product.sizes ?? [];
  const [size, setSize] = useState(sizes.length === 1 ? sizes[0] : '');
  const [askSize, setAskSize] = useState(false);

  function handleAdd() {
    if (sizes.length > 0 && !size) {
      setAskSize(true);
      return false;
    }
    addItem({
      productId: product.id,
      name: product.name,
      price: product.price,
      imageUrl: product.image_url,
      ...(size && { size }),
    });
    setAdded(true);
    setTimeout(() => setAdded(false), 1800);
    return true;
  }

  return (
    <div>
      {sizes.length > 0 && (
        <div className="mb-5">
          <p className="text-xs uppercase tracking-widest2 text-ink/50 mb-2">Tamanho do anel (aro)</p>
          <div className="flex flex-wrap gap-2">
            {sizes.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={size === s}
                onClick={() => {
                  setSize(s);
                  setAskSize(false);
                }}
                className={`min-w-11 h-11 px-3 border text-sm transition-colors ${
                  size === s ? 'bg-ink text-cream border-ink' : 'border-ink/25 hover:border-ink'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
          {askSize && <p className="text-xs text-red-700 mt-2">Escolha o tamanho do anel para continuar.</p>}
        </div>
      )}
      <div className="flex flex-col gap-3 sm:flex-row">
      <button
        onClick={handleAdd}
        disabled={outOfStock}
        className="flex-1 bg-ink text-cream py-3 text-xs uppercase tracking-widest2 hover:bg-ink/90 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
      >
        {outOfStock ? 'Esgotado' : added ? 'Adicionado ✓' : 'Adicionar ao carrinho'}
      </button>
      <button
        onClick={() => {
          if (handleAdd()) router.push('/carrinho');
        }}
        disabled={outOfStock}
        className="flex-1 border border-ink py-3 text-xs uppercase tracking-widest2 hover:bg-ink hover:text-cream transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
      >
        Comprar agora
      </button>
      </div>
    </div>
  );
}
