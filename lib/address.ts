export type ShippingAddress = {
  name: string;
  phone: string;
  street: string;
  number: string;
  complement: string;
  district: string;
  city: string;
  state: string;
};

export const EMPTY_ADDRESS: ShippingAddress = {
  name: '',
  phone: '',
  street: '',
  number: '',
  complement: '',
  district: '',
  city: '',
  state: '',
};

export function parseAddress(input: unknown): { address: ShippingAddress } | { error: string } {
  const raw = (input ?? {}) as Record<string, unknown>;
  const address = { ...EMPTY_ADDRESS };
  for (const key of Object.keys(address) as (keyof ShippingAddress)[]) {
    address[key] = String(raw[key] ?? '').trim().slice(0, 120);
  }
  address.state = address.state.toUpperCase();

  const required: [keyof ShippingAddress, string][] = [
    ['name', 'o nome de quem vai receber'],
    ['street', 'a rua'],
    ['number', 'o número (ou "s/n")'],
    ['district', 'o bairro'],
    ['city', 'a cidade'],
  ];
  for (const [key, label] of required) {
    if (!address[key]) return { error: `Preencha ${label}.` };
  }
  const phoneDigits = address.phone.replace(/\D/g, '');
  if (phoneDigits.length < 10 || phoneDigits.length > 11) return { error: 'Digite um telefone válido, com DDD.' };
  if (!/^[A-Z]{2}$/.test(address.state)) return { error: 'Digite o estado com duas letras (ex: SP).' };
  return { address };
}

type OrderAddressColumns = {
  shipping_cep: string | null;
  shipping_name?: string | null;
  shipping_phone?: string | null;
  shipping_street?: string | null;
  shipping_number?: string | null;
  shipping_complement?: string | null;
  shipping_district?: string | null;
  shipping_city?: string | null;
  shipping_state?: string | null;
};

// Linhas do endereco de um pedido, prontas pra etiqueta.
export function addressLines(order: OrderAddressColumns): string[] {
  if (order.shipping_cep === 'RETIRADA') return ['Retirada na loja'];
  if (!order.shipping_street) return [`CEP ${order.shipping_cep ?? '—'} (endereço não informado)`];
  return [
    [order.shipping_name, order.shipping_phone].filter(Boolean).join(' · '),
    [`${order.shipping_street}, ${order.shipping_number}`, order.shipping_complement].filter(Boolean).join(' — '),
    `${order.shipping_district} — ${order.shipping_city}/${order.shipping_state} — CEP ${order.shipping_cep}`,
  ];
}
