export function normalizePublicCartItems(items, productsById) {
  if (!Array.isArray(items)) return [];

  return items.map((item) => {
    const product = productsById.get(item?.id);
    const available = Math.max(0, Math.floor(Number(product?.estoque_disponivel) || 0));
    const quantity = Math.min(Math.max(0, Math.floor(Number(item?.quantidade) || 0)), available);
    return product && quantity > 0 ? { ...product, quantidade: quantity } : null;
  }).filter(Boolean);
}
