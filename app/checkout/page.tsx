'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';
import { cartKey, useCart } from '@/components/CartProvider';
import { formatPrice } from '@/lib/format';
import PaymentMethods from '@/components/PaymentMethods';
import type { RealShippingQuote } from '@/lib/melhorenvio';
import { EMPTY_ADDRESS, parseAddress, type ShippingAddress } from '@/lib/address';
import { formatPhone } from '@/lib/validators';
import { COMPANY } from '@/lib/company';

const PAYMENT_OPTIONS = ['Pix', 'Cartão de crédito', 'Cartão de débito', 'Boleto bancário'];

const ADDRESS_FIELDS: { key: keyof ShippingAddress; label: string; autoComplete: string; span: string }[] = [
  { key: 'name', label: 'Quem vai receber', autoComplete: 'name', span: 'col-span-6' },
  { key: 'phone', label: 'Telefone com DDD', autoComplete: 'tel-national', span: 'col-span-6' },
  { key: 'street', label: 'Rua', autoComplete: 'address-line1', span: 'col-span-4' },
  { key: 'number', label: 'Número', autoComplete: 'off', span: 'col-span-2' },
  { key: 'complement', label: 'Complemento (opcional)', autoComplete: 'address-line2', span: 'col-span-6' },
  { key: 'district', label: 'Bairro', autoComplete: 'address-level3', span: 'col-span-6' },
  { key: 'city', label: 'Cidade', autoComplete: 'address-level2', span: 'col-span-4' },
  { key: 'state', label: 'UF', autoComplete: 'address-level1', span: 'col-span-2' },
];

export default function CheckoutPage() {
  const supabase = createClient();
  const router = useRouter();
  const { items, total, clear } = useCart();

  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [deliveryMethod, setDeliveryMethod] = useState<'entrega' | 'retirada'>('entrega');
  const [cep, setCep] = useState('');
  const [quotes, setQuotes] = useState<RealShippingQuote[]>([]);
  const [selectedQuoteId, setSelectedQuoteId] = useState<string | null>(null);
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [quoteError, setQuoteError] = useState('');
  const [payment, setPayment] = useState(PAYMENT_OPTIONS[0]);
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState('');
  const [address, setAddress] = useState<ShippingAddress>(EMPTY_ADDRESS);

  const selectedQuote = quotes.find((q) => q.id === selectedQuoteId) ?? null;

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user);
      setCheckingAuth(false);
      const meta = data.user?.user_metadata;
      if (meta) {
        setAddress((a) => ({ ...a, name: a.name || meta.full_name || '', phone: a.phone || meta.phone || '' }));
      }
    });
  }, [supabase]);

  async function handleCalcShipping(e: React.FormEvent) {
    e.preventDefault();
    setQuoteError('');
    setQuotes([]);
    setSelectedQuoteId(null);
    setLoadingQuote(true);

    try {
      const res = await fetch('/api/shipping/quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cep,
          items: items.map((item) => ({ quantity: item.quantity })),
          subtotal: total,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.quotes) {
        setQuoteError(data.error || 'Não foi possível calcular o frete.');
        return;
      }

      setQuotes(data.quotes);
      setSelectedQuoteId(data.quotes[0]?.id ?? null);
    } catch {
      setQuoteError('Não foi possível calcular o frete. Tente novamente.');
    } finally {
      setLoadingQuote(false);
    }
  }

  function handleSelectDeliveryMethod(method: 'entrega' | 'retirada') {
    setDeliveryMethod(method);
    setError('');
    setQuoteError('');
    setQuotes([]);
    setSelectedQuoteId(null);
  }

  async function handleConfirm() {
    if (!user) return;

    const shippingCep = cep.replace(/\D/g, '');

    if (deliveryMethod === 'entrega' && !selectedQuote) {
      setError('Calcule e escolha uma opção de frete antes de continuar.');
      return;
    }

    if (deliveryMethod === 'entrega') {
      const parsed = parseAddress(address);
      if ('error' in parsed) {
        setError(parsed.error);
        return;
      }
    }

    setPlacing(true);
    setError('');

    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: items.map((item) => ({ productId: item.productId, size: item.size, quantity: item.quantity })),
          paymentMethod: payment,
          deliveryMethod,
          shippingCep: deliveryMethod === 'retirada' ? 'RETIRADA' : shippingCep,
          shippingServiceId: deliveryMethod === 'entrega' ? selectedQuote?.id : null,
          address: deliveryMethod === 'entrega' ? address : null,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.url) {
        setError(data.error || 'Não foi possível iniciar o pagamento. Tente novamente.');
        setPlacing(false);
        return;
      }

      clear();
      window.location.href = data.url;
    } catch {
      setError('Não foi possível iniciar o pagamento. Tente novamente.');
      setPlacing(false);
    }
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-4 sm:px-6 py-24 text-center">
        <h1 className="font-serif text-3xl mb-4">Seu carrinho está vazio</h1>
        <Link href="/produtos" className="inline-block bg-ink text-cream px-8 py-3 text-xs uppercase tracking-widest2">
          Ver catálogo
        </Link>
      </div>
    );
  }

  if (checkingAuth) return null;

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 sm:px-6 py-24 text-center">
        <h1 className="font-serif text-3xl mb-4">Entre para finalizar</h1>
        <p className="text-ink/60 mb-8">
          Você precisa estar logada para concluir a compra e acompanhar o pedido.
        </p>
        <div className="flex justify-center gap-4">
          <Link href="/entrar?redirect=/checkout" className="bg-ink text-cream px-8 py-3 text-xs uppercase tracking-widest2">
            Entrar
          </Link>
          <Link href="/cadastro?redirect=/checkout" className="border border-ink px-8 py-3 text-xs uppercase tracking-widest2">
            Criar conta
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-14">
      <h1 className="font-serif text-3xl mb-10">Finalizar compra</h1>

      <div className="grid gap-10 lg:grid-cols-[1.2fr_1fr]">
        <div className="space-y-10">
          <div>
            <p className="text-xs uppercase tracking-widest2 text-ink/50 mb-3">Entrega ou retirada</p>
            <div className="flex gap-2 mb-4">
              <button
                type="button"
                onClick={() => handleSelectDeliveryMethod('entrega')}
                className={`flex-1 border px-4 py-2 text-xs uppercase tracking-widest2 transition-colors ${
                  deliveryMethod === 'entrega' ? 'bg-ink text-cream border-ink' : 'border-ink/20 hover:border-ink'
                }`}
              >
                Receber em casa
              </button>
              <button
                type="button"
                onClick={() => handleSelectDeliveryMethod('retirada')}
                className={`flex-1 border px-4 py-2 text-xs uppercase tracking-widest2 transition-colors ${
                  deliveryMethod === 'retirada' ? 'bg-ink text-cream border-ink' : 'border-ink/20 hover:border-ink'
                }`}
              >
                Retirar pessoalmente
              </button>
            </div>

            {deliveryMethod === 'entrega' ? (
              <>
                <form onSubmit={handleCalcShipping} className="flex gap-2">
                  <input
                    value={cep}
                    onChange={(e) => setCep(e.target.value)}
                    placeholder="CEP (00000-000)"
                    className="flex-1 border border-ink/20 px-3 py-2 text-sm bg-transparent outline-none focus:border-ink"
                  />
                  <button
                    disabled={loadingQuote}
                    className="border border-ink px-4 py-2 text-xs uppercase tracking-widest2 hover:bg-ink hover:text-cream transition-colors disabled:opacity-50"
                  >
                    {loadingQuote ? 'Calculando...' : 'Calcular frete'}
                  </button>
                </form>
                {quoteError && <p className="text-xs text-red-700 mt-2">{quoteError}</p>}
                {quotes.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {quotes.map((q) => (
                      <label
                        key={q.id}
                        className="flex items-center justify-between gap-3 text-sm cursor-pointer border border-ink/10 px-3 py-2 hover:border-ink/30"
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="shippingQuote"
                            checked={selectedQuoteId === q.id}
                            onChange={() => setSelectedQuoteId(q.id)}
                          />
                          <span>
                            {q.service || 'Transportadora'}
                            <span className="text-ink/50">
                              {' '}
                              · {q.minDays > 0 ? `${q.minDays} dias úteis` : 'prazo a confirmar'}
                            </span>
                          </span>
                        </span>
                        <strong>{formatPrice(q.price)}</strong>
                      </label>
                    ))}
                  </div>
                )}

                <p className="text-xs uppercase tracking-widest2 text-ink/50 mt-8 mb-3">Endereço de entrega</p>
                <div className="grid grid-cols-6 gap-3">
                  {ADDRESS_FIELDS.map((field) => (
                    <label key={field.key} className={`${field.span} block`}>
                      <span className="text-[11px] text-ink/50">{field.label}</span>
                      <input
                        value={address[field.key]}
                        onChange={(e) => {
                          const raw = e.target.value;
                          const value =
                            field.key === 'phone' ? formatPhone(raw) : field.key === 'state' ? raw.toUpperCase().slice(0, 2) : raw;
                          setAddress((a) => ({ ...a, [field.key]: value }));
                        }}
                        autoComplete={field.autoComplete}
                        maxLength={120}
                        className="w-full border border-ink/20 px-3 py-2 mt-1 text-sm bg-transparent outline-none focus:border-ink"
                      />
                    </label>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-sm text-ink/70">
                Sem custo de frete. Retire seu pedido em {COMPANY.address}, assim que o pagamento for confirmado.
              </p>
            )}
          </div>

          <div>
            <p className="text-xs uppercase tracking-widest2 text-ink/50 mb-3">Forma de pagamento</p>
            <PaymentMethods />
            <div className="mt-4 space-y-2">
              {PAYMENT_OPTIONS.map((option) => (
                <label key={option} className="flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="radio"
                    name="payment"
                    checked={payment === option}
                    onChange={() => setPayment(option)}
                  />
                  {option}
                </label>
              ))}
            </div>
          </div>
        </div>

        <div className="border border-ink/15 p-6 h-fit">
          <p className="text-xs uppercase tracking-widest2 text-ink/50 mb-4">Resumo do pedido</p>
          <ul className="space-y-2 text-sm mb-4">
            {items.map((item) => (
              <li key={cartKey(item)} className="flex justify-between">
                <span>
                  {item.quantity}x {item.name}
                </span>
                <span>{formatPrice(item.price * item.quantity)}</span>
              </li>
            ))}
          </ul>
          <div className="border-t border-ink/10 pt-4 space-y-1 text-sm">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span>{formatPrice(total)}</span>
            </div>
            <div className="flex justify-between">
              <span>Frete</span>
              <span>
                {deliveryMethod === 'retirada'
                  ? 'Grátis (retirada)'
                  : selectedQuote
                    ? formatPrice(selectedQuote.price)
                    : '—'}
              </span>
            </div>
            <div className="flex justify-between text-base pt-2">
              <strong>Total</strong>
              <strong>{formatPrice(total + (deliveryMethod === 'entrega' ? selectedQuote?.price ?? 0 : 0))}</strong>
            </div>
          </div>

          {error && <p className="text-xs text-red-700 mt-3">{error}</p>}

          <button
            onClick={handleConfirm}
            disabled={placing}
            className="mt-6 w-full bg-ink text-cream py-3 text-xs uppercase tracking-widest2 hover:bg-ink/90 transition-colors disabled:opacity-50"
          >
            {placing ? 'Redirecionando...' : 'Ir para pagamento'}
          </button>
          <p className="text-[11px] text-ink/40 mt-3 text-center">
            Você vai ser redirecionada para o ambiente seguro do Mercado Pago para concluir o pagamento.
          </p>
        </div>
      </div>
    </div>
  );
}
