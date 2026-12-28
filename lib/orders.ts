import { createAdminClient } from '@/lib/supabase/admin';
import { getPayment, mapPaymentMethodLabel, PaymentNotFoundError } from '@/lib/mercadopago';
import { sendEmail } from '@/lib/resend';
import { adminNewOrderEmail, customerOrderConfirmationEmail } from '@/lib/email-templates';

export const PAID_STATUSES = ['pago', 'enviado', 'entregue'];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Consulta o pagamento direto no Mercado Pago e atualiza o pedido. Pode ser chamada varias
// vezes pro mesmo pagamento: estoque e e-mails so acontecem na primeira confirmacao.
export async function processPayment(paymentId: string) {
  if (!/^\d{1,30}$/.test(paymentId)) return;

  let payment;
  try {
    payment = await getPayment(paymentId);
  } catch (err) {
    if (err instanceof PaymentNotFoundError) return;
    throw err;
  }

  const orderId = payment.external_reference;
  if (!orderId || !UUID.test(orderId)) return;

  const admin = createAdminClient();
  const { data: order, error: orderError } = await admin
    .from('orders')
    .select('*')
    .eq('id', orderId)
    .maybeSingle();
  if (orderError) throw orderError;
  if (!order) return;

  const mpPaymentId = String(payment.id);

  if (payment.status === 'refunded' || payment.status === 'charged_back') {
    if (order.mp_payment_id === mpPaymentId) {
      const { error } = await admin.from('orders').update({ status: 'cancelado' }).eq('id', orderId);
      if (error) throw error;
    }
    return;
  }

  if (payment.status === 'rejected' || payment.status === 'cancelled') {
    // uma tentativa recusada nao pode derrubar um pedido que ja foi pago por outra
    const { error } = await admin
      .from('orders')
      .update({ status: 'cancelado' })
      .eq('id', orderId)
      .eq('status', 'pendente')
      .is('paid_at', null);
    if (error) throw error;
    return;
  }

  if (payment.status !== 'approved') return;

  if (payment.currency_id !== 'BRL' || payment.transaction_amount + 0.01 < Number(order.total)) {
    console.error(`Pagamento ${mpPaymentId} com valor menor que o pedido ${orderId} — não confirmado.`);
    return;
  }

  const { data: confirmed, error: confirmError } = await admin
    .from('orders')
    .update({
      status: ['pendente', 'cancelado'].includes(order.status) ? 'pago' : order.status,
      mp_payment_id: mpPaymentId,
      payment_method: mapPaymentMethodLabel(payment.payment_type_id),
      paid_at: new Date().toISOString(),
    })
    .eq('id', orderId)
    .is('paid_at', null)
    .select('*');
  if (confirmError) throw confirmError;
  if (!confirmed || confirmed.length === 0) return; // ja tinha sido confirmado antes

  const paidOrder = confirmed[0];

  const { data: items } = await admin
    .from('order_items')
    .select('product_id, product_name, unit_price, quantity, size')
    .eq('order_id', orderId);

  for (const item of items ?? []) {
    if (!item.product_id) continue;
    const { error } = await admin.rpc('decrement_product_stock', {
      p_product_id: item.product_id,
      p_quantity: item.quantity,
    });
    if (error) console.error(`Erro ao baixar estoque do produto ${item.product_id}:`, error);
  }

  const { data: customer } = await admin
    .from('profiles')
    .select('full_name, email')
    .eq('id', paidOrder.user_id)
    .maybeSingle();
  const customerName = customer?.full_name || 'Cliente';
  const summary = { ...paidOrder, items: items ?? [] };

  const { data: admins } = await admin.from('profiles').select('email').eq('is_admin', true);
  const adminEmails = new Set((admins ?? []).map((a) => a.email).filter((e): e is string => Boolean(e)));
  // caixa dedicada pra receber avisos de pedido, mesmo sem ter login/admin no site
  if (process.env.ORDER_NOTIFICATION_EMAIL) adminEmails.add(process.env.ORDER_NOTIFICATION_EMAIL);

  if (adminEmails.size > 0) {
    await sendEmail({
      to: Array.from(adminEmails),
      subject: `Novo pedido pago — ${customerName}`,
      html: adminNewOrderEmail(summary, customerName),
    });
  }

  if (customer?.email) {
    await sendEmail({
      to: customer.email,
      subject: 'Obrigada pela sua compra! — Maisa Magri',
      html: customerOrderConfirmationEmail(summary, customerName),
    });
  }
}
