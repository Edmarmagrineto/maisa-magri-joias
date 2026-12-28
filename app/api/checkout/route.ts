import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { createPreference } from '@/lib/mercadopago';
import { calculateRealShipping } from '@/lib/melhorenvio';
import { parseAddress, type ShippingAddress } from '@/lib/address';
import { getSiteUrl } from '@/lib/site';
import { isRateLimited } from '@/lib/rate-limit';

const PAYMENT_OPTIONS = ['Pix', 'Cartão de crédito', 'Cartão de débito', 'Boleto bancário'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_PER_ITEM = 10;

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return fail('É preciso estar logada para finalizar a compra.', 401);
  if (isRateLimited(`checkout:${user.id}`, 10)) return fail('Muitas tentativas. Aguarde um minuto.', 429);

  const body = await request.json().catch(() => null);
  if (!body || !Array.isArray(body.items) || body.items.length === 0) return fail('Carrinho vazio.');
  if (body.items.length > 50) return fail('Carrinho com itens demais.');

  // junta linhas repetidas e confere as quantidades
  const lines = new Map<string, { id: string; size: string; quantity: number }>();
  for (const item of body.items) {
    const id = String(item?.productId ?? '');
    const quantity = Number(item?.quantity);
    if (!UUID.test(id) || !Number.isInteger(quantity) || quantity < 1) return fail('Carrinho inválido.');
    const size = String(item?.size ?? '').slice(0, 20);
    const key = `${id}|${size}`;
    lines.set(key, { id, size, quantity: (lines.get(key)?.quantity ?? 0) + quantity });
  }

  const paymentMethod = PAYMENT_OPTIONS.includes(body.paymentMethod) ? body.paymentMethod : 'A definir';
  const pickup = body.deliveryMethod === 'retirada';

  // busca preco e estoque no banco — nunca confia no que vem do navegador
  const { data: products, error: productsError } = await supabase
    .from('products')
    .select('id, name, price, stock, sizes, is_active')
    .in('id', Array.from(new Set(Array.from(lines.values(), (l) => l.id))));
  if (productsError || !products) return fail('Não foi possível validar os itens do carrinho.');

  const orderItems = [];
  // o estoque vale pra peca inteira, somando os tamanhos
  const totals = new Map<string, number>();
  for (const l of lines.values()) totals.set(l.id, (totals.get(l.id) ?? 0) + l.quantity);

  for (const { id, size, quantity } of lines.values()) {
    const product = products.find((p) => p.id === id);
    if (!product || !product.is_active) {
      return fail('Uma peça do carrinho não está mais disponível. Remova e tente novamente.', 409);
    }
    const sizes: string[] = product.sizes ?? [];
    if (sizes.length > 0 && !sizes.includes(size)) {
      return fail(`Escolha o tamanho de "${product.name}": remova do carrinho e adicione de novo.`, 409);
    }
    const total = totals.get(id)!;
    if (total > MAX_PER_ITEM) return fail(`Máximo de ${MAX_PER_ITEM} unidades por peça.`);
    if (total > product.stock) {
      return fail(
        product.stock > 0
          ? `Só há ${product.stock} unidade(s) de "${product.name}" em estoque.`
          : `"${product.name}" está esgotada.`,
        409
      );
    }
    orderItems.push({ product_id: product.id, product_name: product.name, unit_price: Number(product.price), quantity, size: sizes.length > 0 ? size : null });
  }

  const subtotal = orderItems.reduce((sum, i) => sum + i.unit_price * i.quantity, 0);

  // frete tambem e recalculado aqui a partir do CEP e do servico escolhido
  let shippingCost = 0;
  let shippingCep = 'RETIRADA';
  let address: ShippingAddress | null = null;

  if (!pickup) {
    const cep = String(body.shippingCep ?? '').replace(/\D/g, '');
    const serviceId = String(body.shippingServiceId ?? '');
    if (cep.length !== 8 || !serviceId) return fail('Calcule e escolha uma opção de frete antes de continuar.');

    const parsed = parseAddress(body.address);
    if ('error' in parsed) return fail(parsed.error);
    address = parsed.address;

    try {
      const itemCount = orderItems.reduce((sum, i) => sum + i.quantity, 0);
      const quotes = await calculateRealShipping({ toCep: cep, itemCount, subtotal });
      const chosen = quotes.find((q) => q.id === serviceId);
      if (!chosen) return fail('A opção de frete escolhida não está mais disponível. Calcule novamente.', 409);
      shippingCost = chosen.price;
      shippingCep = cep;
    } catch (err) {
      console.error('Erro ao revalidar frete no checkout:', err);
      return fail('Não foi possível confirmar o frete agora. Tente novamente.', 502);
    }
  }

  // o pedido so e gravado pelo servidor: o cliente nao tem permissao de escrever em orders
  const admin = createAdminClient();
  const { data: order, error: orderError } = await admin
    .from('orders')
    .insert({
      user_id: user.id,
      payment_method: paymentMethod,
      shipping_cep: shippingCep,
      shipping_cost: shippingCost,
      total: Math.round((subtotal + shippingCost) * 100) / 100,
      status: 'pendente',
      shipping_name: address?.name ?? null,
      shipping_phone: address?.phone ?? null,
      shipping_street: address?.street ?? null,
      shipping_number: address?.number ?? null,
      shipping_complement: address?.complement || null,
      shipping_district: address?.district ?? null,
      shipping_city: address?.city ?? null,
      shipping_state: address?.state ?? null,
    })
    .select('id')
    .single();

  if (orderError || !order) {
    console.error('Erro ao criar pedido:', orderError);
    return fail('Não foi possível criar o pedido.', 500);
  }

  const { error: itemsError } = await admin
    .from('order_items')
    .insert(orderItems.map((item) => ({ ...item, order_id: order.id })));

  if (itemsError) {
    console.error('Erro ao salvar itens do pedido:', itemsError);
    await admin.from('orders').delete().eq('id', order.id);
    return fail('Não foi possível salvar os itens do pedido.', 500);
  }

  const preferenceItems = orderItems.map((item) => ({
    title: item.size ? `${item.product_name} (aro ${item.size})` : item.product_name,
    quantity: item.quantity,
    unit_price: item.unit_price,
  }));
  if (shippingCost > 0) preferenceItems.push({ title: 'Frete', quantity: 1, unit_price: shippingCost });

  try {
    const preference = await createPreference({
      orderId: order.id,
      items: preferenceItems,
      payerEmail: user.email!,
      siteUrl: getSiteUrl(new URL(request.url).origin),
    });
    await admin.from('orders').update({ mp_preference_id: preference.id }).eq('id', order.id);
    return NextResponse.json({ url: preference.init_point, orderId: order.id });
  } catch (err) {
    console.error('Erro ao iniciar pagamento:', err);
    await admin.from('orders').update({ status: 'cancelado' }).eq('id', order.id);
    return fail('Falha ao iniciar o pagamento. Tente novamente.', 502);
  }
}
