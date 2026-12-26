import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendEmail } from '@/lib/resend';
import { returnRequestAdminEmail, returnRequestCustomerEmail } from '@/lib/email-templates';
import { PAID_STATUSES } from '@/lib/orders';
import { COMPANY } from '@/lib/company';

// Direito de arrependimento pelo proprio site, com confirmacao imediata
// (Decreto 7.962/2013, art. 5).
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Entre na sua conta.' }, { status: 401 });

  const admin = createAdminClient();
  const { data: updated, error } = await admin
    .from('orders')
    .update({ return_requested_at: new Date().toISOString() })
    .eq('id', id)
    .eq('user_id', user.id)
    .in('status', PAID_STATUSES)
    .is('return_requested_at', null)
    .select('id');

  if (error || !updated || updated.length === 0) {
    return NextResponse.json({ error: 'Não foi possível registrar o pedido de devolução.' }, { status: 400 });
  }

  await sendEmail({
    to: process.env.ORDER_NOTIFICATION_EMAIL || COMPANY.email,
    subject: `Devolução solicitada — pedido #${id.slice(0, 8)}`,
    html: returnRequestAdminEmail(id, user.email ?? ''),
  });
  if (user.email) {
    await sendEmail({
      to: user.email,
      subject: 'Recebemos seu pedido de devolução — Maisa Magri',
      html: returnRequestCustomerEmail(id),
    });
  }

  return NextResponse.json({ ok: true });
}
