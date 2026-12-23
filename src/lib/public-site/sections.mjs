export const PUBLIC_SITE_SECTIONS = Object.freeze([
  ["sobre", "Sobre a profissional"],
  ["equipe", "Equipe"],
  ["campanha", "Campanha"],
  ["clinica", "Fotos da clínica"],
  ["servicos", "Serviços"],
  ["loja", "Lojinha"],
  ["depoimentos", "Depoimentos"],
  ["video", "Vídeo institucional"],
  ["faq", "Perguntas frequentes"],
  ["agendar", "Agendamento"],
  ["localizacao", "Localização"],
]);

const DEFAULT_ORDER = PUBLIC_SITE_SECTIONS.map(([key]) => key);

// Seções criadas depois que a clínica salvou a ordem entram logo após a vizinha original.
export function normalizeSectionOrder(value) {
  const saved = Array.isArray(value) ? value.map((item) => String(item || "")) : [];
  const order = Array.from(new Set(saved.filter((key) => DEFAULT_ORDER.includes(key))));
  DEFAULT_ORDER.forEach((key, index) => {
    if (order.includes(key)) return;
    const previous = index ? order.indexOf(DEFAULT_ORDER[index - 1]) : -1;
    order.splice(previous + 1, 0, key);
  });
  return order;
}
