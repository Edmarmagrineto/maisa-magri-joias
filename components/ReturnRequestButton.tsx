'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function ReturnRequestButton({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  async function handleClick() {
    if (!confirm('Pedir a devolução deste pedido? Vamos entrar em contato com as instruções.')) return;
    setSending(true);
    setError('');
    const res = await fetch(`/api/orders/${orderId}/return`, { method: 'POST' }).catch(() => null);
    setSending(false);
    if (!res?.ok) {
      setError('Não foi possível enviar. Fale com a gente pelo WhatsApp.');
      return;
    }
    router.refresh();
  }

  return (
    <div className="mt-3">
      <button
        onClick={handleClick}
        disabled={sending}
        className="text-xs underline text-ink/60 hover:text-ink disabled:opacity-50"
      >
        {sending ? 'Enviando...' : 'Pedir devolução deste pedido'}
      </button>
      {error && <p className="text-xs text-red-700 mt-1">{error}</p>}
    </div>
  );
}
