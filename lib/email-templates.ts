import { formatPrice } from '@/lib/format';
import { addressLines } from '@/lib/address';
import { COMPANY } from '@/lib/company';
import { getSiteUrl } from '@/lib/site';

type OrderItemSummary = { product_name: string; quantity: number; unit_price: number; size?: string | null };

type OrderSummary = {
  id: string;
  total: number;
  payment_method: string;
  shipping_cep: string | null;
  shipping_name?: string | null;
  shipping_phone?: string | null;
  shipping_street?: string | null;
  shipping_number?: string | null;
  shipping_complement?: string | null;
  shipping_district?: string | null;
  shipping_city?: string | null;
  shipping_state?: string | null;
  items: OrderItemSummary[];
};

// nomes e enderecos sao digitados pelo cliente: nunca entram como HTML
function escapeHtml(value: string) {
  return value.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!
  );
}

function wrap(content: string) {
  const company = [COMPANY.razaoSocial || COMPANY.tradeName, COMPANY.cnpj && `CNPJ ${COMPANY.cnpj}`, COMPANY.address, COMPANY.cityUf]
    .filter(Boolean)
    .join(' · ');
  return `
    <div style="font-family: Georgia, serif; max-width: 480px; margin: 0 auto; color: #111;">
      ${content}
      <p style="margin-top:24px; font-size:11px; color:#888;">${company}</p>
    </div>
  `;
}

function itemsRows(items: OrderItemSummary[]) {
  return items
    .map(
      (item) => `
        <tr>
          <td style="padding:8px 0;">${item.quantity}x ${escapeHtml(item.product_name)}${item.size ? ` — aro ${escapeHtml(item.size)}` : ''}</td>
          <td style="padding:8px 0; text-align:right;">${formatPrice(item.unit_price * item.quantity)}</td>
        </tr>`
    )
    .join('');
}

function addressHtml(order: OrderSummary) {
  return addressLines(order).map(escapeHtml).join('<br>');
}

export function adminNewOrderEmail(order: OrderSummary, customerName: string) {
  return wrap(`
      <h1 style="font-size: 20px;">Novo pedido pago 🎉</h1>
      <p>Cliente: <strong>${escapeHtml(customerName)}</strong></p>
      <p>Pedido #${order.id.slice(0, 8)} — pagamento via ${escapeHtml(order.payment_method)}</p>
      <table style="width:100%; border-collapse:collapse; margin-top:12px;">
        ${itemsRows(order.items)}
      </table>
      <p style="margin-top:16px; font-size:18px;"><strong>Total: ${formatPrice(order.total)}</strong></p>
      <p style="font-size:13px; color:#666;">${addressHtml(order)}</p>
  `);
}

export function customerOrderConfirmationEmail(order: OrderSummary, customerName: string) {
  return wrap(`
      <h1 style="font-size: 20px;">Obrigada pela compra, ${escapeHtml(customerName)}!</h1>
      <p>Recebemos seu pagamento e já estamos preparando seu pedido #${order.id.slice(0, 8)}.</p>
      <table style="width:100%; border-collapse:collapse; margin-top:12px;">
        ${itemsRows(order.items)}
      </table>
      <p style="margin-top:16px; font-size:18px;"><strong>Total: ${formatPrice(order.total)}</strong></p>
      <p style="font-size:13px; color:#666;">Pagamento: ${escapeHtml(order.payment_method)}</p>
      <p style="font-size:13px; color:#666;">${
        order.shipping_cep === 'RETIRADA' ? `Retirada pessoalmente em ${COMPANY.address}.` : addressHtml(order)
      }</p>
      <p style="margin-top:20px; font-size:13px; color:#666;">
        Acompanhe o pedido na sua conta. Você pode desistir da compra em até 7 dias após o recebimento —
        veja a <a href="${getSiteUrl()}/trocas-e-devolucoes">política de trocas e devoluções</a>.
      </p>
  `);
}

export function returnRequestAdminEmail(orderId: string, customerEmail: string) {
  return wrap(`
      <h1 style="font-size: 20px;">Devolução solicitada</h1>
      <p>Pedido #${orderId.slice(0, 8)} — cliente ${escapeHtml(customerEmail)}.</p>
      <p>Responda com as instruções de envio e faça o reembolso no Mercado Pago.</p>
  `);
}

export function returnRequestCustomerEmail(orderId: string) {
  return wrap(`
      <h1 style="font-size: 20px;">Recebemos seu pedido de devolução</h1>
      <p>Registramos a devolução do pedido #${orderId.slice(0, 8)}. Vamos entrar em contato com as instruções de envio.</p>
      <p style="font-size:13px; color:#666;">Dúvidas: ${COMPANY.whatsappLabel} ou ${COMPANY.email}.</p>
  `);
}
