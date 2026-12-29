const WHATSAPP_NUMBER = "5577999358704";
const segmentMessages = {
  demo: "Olá! Vim pela demonstração da NexaWi Clínicas e quero saber mais.",
  teste: "Olá! Vim pelo site da NexaWi Clínicas e quero ajuda para começar o teste grátis.",
  odontologia: "Olá! Vim pelo site da NexaWi Clínicas e quero conhecer o sistema para a minha clínica odontológica.",
};
export function marketingSignupHref(plan, segment) {
  const query = new URLSearchParams({ plan: String(plan || "starter").toLowerCase() });
  if (segment) query.set("segment", segment);
  return `/cadastro?${query.toString()}`;
}
export function marketingWhatsAppHref(segment) {
  const message = segmentMessages[segment] || "Olá! Vim pelo site da NexaWi Clínicas e quero conhecer o sistema.";
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}
export function pricingEventData(plan, segment) {
  return { plan, ...(segment ? { segment } : {}) };
}
