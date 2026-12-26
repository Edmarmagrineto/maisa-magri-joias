// Aceita apenas caminhos internos. Sem isso, um link como /entrar?redirect=javascript:...
// executaria codigo no navegador de quem fizesse login.
export function safeRedirect(value: string | null, fallback = '/conta') {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return fallback;
  if (/[\\\u0000-\u001f]/.test(value)) return fallback;
  return value;
}
