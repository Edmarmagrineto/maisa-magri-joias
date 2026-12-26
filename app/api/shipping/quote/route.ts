import { NextResponse } from 'next/server';
import { calculateRealShipping } from '@/lib/melhorenvio';
import { clientIp, isRateLimited } from '@/lib/rate-limit';

export async function POST(request: Request) {
  if (isRateLimited(`quote:${clientIp(request)}`, 20)) {
    return NextResponse.json({ error: 'Muitas consultas seguidas. Aguarde um minuto.' }, { status: 429 });
  }

  const body = await request.json().catch(() => ({}));
  const cep = String(body.cep ?? '').replace(/\D/g, '');
  const count = Array.isArray(body.items)
    ? body.items.reduce((sum: number, i: { quantity?: number }) => sum + (Number(i.quantity) || 1), 0)
    : 1;
  const itemCount = Math.min(Math.max(Math.round(count), 1), 100);
  const subtotal = Math.min(Math.max(Number(body.subtotal) || 0, 0), 100_000);

  if (cep.length !== 8) {
    return NextResponse.json({ error: 'Digite um CEP válido com 8 dígitos.' }, { status: 400 });
  }

  try {
    const quotes = await calculateRealShipping({ toCep: cep, itemCount, subtotal });
    if (quotes.length === 0) {
      return NextResponse.json({ error: 'Nenhuma opção de frete disponível para esse CEP.' }, { status: 422 });
    }
    return NextResponse.json({ quotes });
  } catch (err) {
    console.error('Erro ao calcular frete real:', err);
    return NextResponse.json(
      { error: 'Não foi possível calcular o frete agora. Tente novamente em instantes.' },
      { status: 502 }
    );
  }
}
