// Endereco publico canonico do site. O dominio sem "www" responde com redirecionamento 308,
// e o Mercado Pago nao segue redirecionamento na notificacao de pagamento.
export function getSiteUrl(fallbackOrigin?: string) {
  const url = process.env.NEXT_PUBLIC_SITE_URL || fallbackOrigin || 'https://www.maisamagri.com.br';
  return url.replace(/\/+$/, '').replace(/^https:\/\/maisamagri\.com\.br$/, 'https://www.maisamagri.com.br');
}
