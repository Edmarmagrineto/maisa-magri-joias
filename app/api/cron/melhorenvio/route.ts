import { NextResponse } from 'next/server';
import { keepTokenAlive } from '@/lib/melhorenvio';

export const dynamic = 'force-dynamic';

// Agendado em vercel.json. So renova quando falta pouco pra vencer, entao chamar de fora nao tem efeito.
export async function GET() {
  try {
    await keepTokenAlive();
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('Erro ao manter a conexão do Melhor Envio:', err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
