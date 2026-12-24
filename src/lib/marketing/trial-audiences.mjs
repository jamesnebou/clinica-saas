// Públicos da página de teste grátis. O anúncio escolhe o texto pelo link (?para=unhas) e a pessoa pode trocar na página.
export const DEFAULT_AUDIENCE = Object.freeze({ id: "beleza", label: "Beleza e estética", headline: "Seu negócio de beleza organizado, da agenda ao caixa.", place: "negócio", services: ["Escova", "Manicure", "Maquiagem"], price: 100 });

export const TRIAL_AUDIENCES = Object.freeze([
  { id: "estetica", label: "Estética", headline: "Sua clínica de estética organizada, da agenda ao caixa.", place: "clínica", services: ["Drenagem", "Limpeza de pele", "Peeling"], price: 180 },
  { id: "salao", label: "Salão", headline: "Seu salão de beleza organizado, da agenda ao caixa.", place: "salão", services: ["Escova", "Corte e hidratação", "Coloração"], price: 120 },
  { id: "unhas", label: "Unhas", headline: "Sua agenda de unhas organizada, do horário ao caixa.", place: "espaço", services: ["Pé e mão", "Alongamento", "Manutenção"], price: 100 },
  { id: "maquiagem", label: "Maquiagem", headline: "Sua agenda de maquiagem organizada, do horário ao caixa.", place: "espaço", services: ["Madrinha", "Maquiagem social", "Penteado"], price: 180 },
  { id: "cilios", label: "Cílios e sobrancelhas", headline: "Sua agenda de cílios e sobrancelhas organizada, do horário ao caixa.", place: "espaço", services: ["Design", "Extensão de cílios", "Henna"], price: 150 },
].map(Object.freeze));

export function resolveAudience(id) {
  return TRIAL_AUDIENCES.find((item) => item.id === id) || DEFAULT_AUDIENCE;
}

export function audienceLabel(id) {
  return [DEFAULT_AUDIENCE, ...TRIAL_AUDIENCES].find((item) => item.id === id)?.label || null;
}
