import { NextResponse } from 'next/server';
import { processPayment } from '@/lib/orders';

export async function POST(request: Request) {
  const url = new URL(request.url);
  let topic = url.searchParams.get('type') || url.searchParams.get('topic');
  let paymentId = url.searchParams.get('data.id') || url.searchParams.get('id');

  if (!paymentId) {
    try {
      const body = await request.json();
      paymentId = body?.data?.id ? String(body.data.id) : null;
      topic = topic || body?.type || null;
    } catch {
      // sem corpo JSON — segue com o que veio na query string
    }
  }

  // o Mercado Pago tambem avisa outras coisas (ex: merchant_order) — ignoramos sem erro
  if (!paymentId || (topic && topic !== 'payment')) {
    return NextResponse.json({ received: true });
  }

  try {
    await processPayment(paymentId);
    return NextResponse.json({ received: true });
  } catch (err) {
    console.error('Erro no webhook do Mercado Pago:', err);
    // responde erro pra o Mercado Pago tentar de novo — melhor do que perder um pagamento
    return NextResponse.json({ received: false }, { status: 500 });
  }
}
