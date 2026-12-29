// Acrescenta a campanha (utm) ao fim da mensagem do WhatsApp, para sabermos de onde a pessoa veio.
const KEY = 'nexawi_origem'
const clean = (value) => (value || '').replace(/[^\p{L}\p{N} _.|-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60)

export function originFrom(search) {
  const query = new URLSearchParams(search)
  const [source, medium, campaign, content] = ['source', 'medium', 'campaign', 'content'].map((name) => clean(query.get(`utm_${name}`)))
  if (campaign) return `Campanha: ${campaign}${content ? ` / anúncio: ${content}` : ''}${source ? ` / ${source}` : ''}`
  return source ? `Origem: ${source}${medium ? ` (${medium})` : ''}` : ''
}

export function withOrigin(href, origin) {
  if (!origin) return href
  const url = new URL(href)
  const text = url.searchParams.get('text') || 'Olá!'
  if (text.includes(origin)) return href
  return `${url.origin}${url.pathname}?text=${encodeURIComponent(`${text}\n\n${origin}`)}`
}

export function currentOrigin() {
  const fresh = originFrom(window.location.search)
  try {
    if (fresh) window.sessionStorage.setItem(KEY, fresh)
    return fresh || window.sessionStorage.getItem(KEY) || ''
  } catch {
    return fresh
  }
}
