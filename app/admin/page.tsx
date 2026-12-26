import Link from 'next/link';
import Image from 'next/image';
import { redirect } from 'next/navigation';
import { getCurrentProfile } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { formatPrice } from '@/lib/format';
import { getMelhorEnvioStatus } from '@/lib/melhorenvio';
import type { Product } from '@/lib/types';

export const revalidate = 0;

const CATEGORIES = ['Brincos', 'Colares', 'Pulseiras', 'Anéis'];

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ melhorenvio?: string; categoria?: string }>;
}) {
  const filters = await searchParams;
  const { user, profile } = await getCurrentProfile();
  if (!user) redirect('/entrar?redirect=/admin');
  if (!profile?.is_admin) redirect('/conta');

  const activeCategory = filters.categoria && CATEGORIES.includes(filters.categoria)
    ? filters.categoria
    : null;

  const supabase = await createClient();
  let query = supabase.from('products').select('*').order('created_at', { ascending: false });
  if (activeCategory) query = query.eq('category', activeCategory);
  const { data: products } = await query;

  const shippingStatus = await getMelhorEnvioStatus();

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-14">
      {filters.melhorenvio === 'conectado' && (
        <p className="mb-6 border border-ink/15 bg-sand/40 px-4 py-3 text-sm">
          Frete real conectado com sucesso.
        </p>
      )}
      {filters.melhorenvio === 'erro' && (
        <p className="mb-6 border border-red-700/30 bg-red-50 px-4 py-3 text-sm text-red-700">
          Não foi possível conectar o cálculo de frete real. Tente novamente.
        </p>
      )}

      <div className="mb-6 border border-ink/15 px-4 py-3 flex items-center justify-between text-sm">
        <span>
          Cálculo de frete real (Melhor Envio):{' '}
          {shippingStatus === 'conectado' ? (
            <strong>conectado</strong>
          ) : (
            <strong className="text-red-700">
              {shippingStatus === 'expirado' ? 'conexão expirada — clientes não conseguem calcular frete' : 'não conectado'}
            </strong>
          )}
        </span>
        <a href="/api/melhorenvio/connect" className="underline hover:no-underline">
          {shippingStatus === 'conectado' ? 'Reconectar' : 'Conectar agora'}
        </a>
      </div>

      <div className="flex items-center justify-between mb-10">
        <div>
          <p className="text-xs uppercase tracking-widest2 text-ink/50">Área administrativa</p>
          <h1 className="font-serif text-3xl mt-2">Gerenciar peças</h1>
        </div>
        <Link
          href="/admin/produtos/novo"
          className="bg-ink text-cream px-5 py-3 text-xs uppercase tracking-widest2 hover:bg-ink/90 transition-colors"
        >
          + Nova peça
        </Link>
      </div>

      <div className="flex flex-wrap gap-2 mb-6">
        <Link
          href="/admin"
          className={`px-4 py-2 text-xs uppercase tracking-widest2 border ${
            !activeCategory ? 'bg-ink text-cream border-ink' : 'border-ink/20 hover:border-ink'
          }`}
        >
          Todas
        </Link>
        {CATEGORIES.map((cat) => (
          <Link
            key={cat}
            href={`/admin?categoria=${cat}`}
            className={`px-4 py-2 text-xs uppercase tracking-widest2 border ${
              activeCategory === cat ? 'bg-ink text-cream border-ink' : 'border-ink/20 hover:border-ink'
            }`}
          >
            {cat}
          </Link>
        ))}
      </div>

      <div className="divide-y divide-ink/10 border-t border-b border-ink/10">
        {(products as Product[] | null)?.map((product) => (
          <Link
            key={product.id}
            href={`/admin/produtos/${product.id}`}
            className="flex items-center gap-4 py-4 hover:bg-sand/40 px-2 transition-colors"
          >
            <div className="relative h-16 w-14 shrink-0 bg-sand">
              {product.image_url && (
                <Image src={product.image_url} alt={product.name} fill className="object-cover" />
              )}
            </div>
            <div className="flex-1">
              <p className="font-serif">{product.name}</p>
              <p className="text-xs text-ink/50">
                {product.category} · Estoque: {product.stock}
                {!product.is_active && <span className="ml-2 text-red-700">· Oculta do site</span>}
              </p>
            </div>
            <p className="text-sm">{formatPrice(product.price)}</p>
          </Link>
        ))}
        {(!products || products.length === 0) && (
          <p className="py-10 text-center text-ink/50">
            {activeCategory ? `Nenhuma peça em ${activeCategory} ainda.` : 'Nenhuma peça cadastrada ainda.'}
          </p>
        )}
      </div>
    </div>
  );
}
