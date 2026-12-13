const image = (name) => `/demo/${name}.webp`;

export const DEMO_PROFESSIONAL_IMAGES = {
  "Dra. Helena Martins": image("professional-helena"),
  "Camila Duarte": image("professional-camila"),
  "Marina Lopes": image("professional-marina"),
  "Rafaela Nunes": image("professional-rafaela"),
  "Isabela Freitas": image("professional-isabela"),
  "Beatriz Andrade": image("professional-beatriz"),
};

export const DEMO_PROCEDURE_IMAGES = Object.fromEntries(
  ["limpeza", "botox", "harmonizacao", "bioestimulador", "microderme", "drenagem", "cilios", "peeling", "skinbooster", "massagem", "radiofrequencia", "sobrancelha"]
    .map((key) => [key, image(`procedure-${key}`)]),
);

export const DEMO_PRODUCT_IMAGES = Object.fromEntries(
  [["DEMO-SERUM", "serum"], ["DEMO-FPS", "protetor"], ["DEMO-KIT", "kit"], ["DEMO-SAB", "sabonete"],
    ["DEMO-HIDRA", "hidratante"], ["DEMO-MASC", "mascara"], ["DEMO-OLEO", "oleo"], ["DEMO-NEC", "necessaire"]]
    .map(([sku, key]) => [sku, image(`product-${key}`)]),
);

// The two short illustrative clips are licensed for website use by Pexels.
// https://www.pexels.com/video/a-woman-having-a-skin-treatment-inside-a-clinic-4264904/
// https://www.pexels.com/video/modern-clinic-interior-with-reception-area-34440343/
export const DEMO_SITE_CONTENT = {
  publicado: true,
  lojinha_ativa: true,
  eyebrow: "Estética e bem-estar",
  titulo_hero: "NexaWi Clínicas Demo",
  subtitulo_hero: "Conheça uma clínica fictícia completa: equipe, tratamentos, loja e agendamento em uma só experiência.",
  nome_profissional: "Dra. Helena Martins",
  bio_profissional: "A Dra. Helena Martins representa a equipe fictícia desta demonstração. Aqui você conhece como uma clínica pode apresentar seus cuidados, profissionais e ambiente com clareza antes do agendamento.",
  credencial_1: "Atendimento personalizado",
  credencial_2: "Equipe multidisciplinar",
  credencial_3: "Ambiente acolhedor",
  hero_image_url: image("clinic-hero-desktop"),
  hero_mobile_image_url: image("clinic-hero-mobile"),
  profissional_image_url: image("professional-helena"),
  clinica_foto_1: image("clinic-hero-desktop"),
  clinica_foto_2: image("clinic-treatment-room"),
  clinica_foto_3: image("clinic-consultation-room"),
  faq_ativo: true,
  faq_titulo: "Dúvidas frequentes",
  faq_subtitulo: "Informações gerais para conhecer o funcionamento de uma clínica de estética.",
  faq_items: [
    { pergunta: "Como faço para agendar uma avaliação?", resposta: "Escolha um procedimento e um horário disponível na seção Agendamento. A clínica confirma os detalhes antes do atendimento." },
    { pergunta: "Preciso passar por avaliação antes de um procedimento?", resposta: "Alguns cuidados exigem avaliação individual. A profissional orienta sobre indicação, expectativas e possíveis restrições durante a consulta." },
    { pergunta: "Posso remarcar ou cancelar?", resposta: "Sim. Consulte a política da clínica e entre em contato com antecedência para verificar a disponibilidade de outro horário." },
    { pergunta: "Quais formas de pagamento são aceitas?", resposta: "As opções disponíveis e eventual sinal são apresentados no agendamento ou no checkout, antes da confirmação." },
    { pergunta: "Os produtos da lojinha podem ser retirados na clínica?", resposta: "Quando a retirada estiver disponível, essa opção aparece no checkout junto com as informações do pedido." },
    { pergunta: "As fotos e os profissionais deste site são reais?", resposta: "Não. Esta é uma clínica demonstrativa; nomes, imagens, produtos e informações foram criados ou selecionados apenas para ilustrar a experiência." },
  ],
  campanha_ativa: true,
  campanha_titulo: "Uma pausa para cuidar de você",
  campanha_subtitulo: "Descubra como uma clínica pode apresentar seus cuidados em destaque.",
  campanha_texto: "Vídeo ilustrativo da experiência de cuidado. Os atendimentos exibidos não pertencem a esta clínica fictícia e não representam promessa de resultado.",
  campanha_cta_label: "Ver procedimentos",
  campanha_cta_url: "#servicos",
  campanha_media_url: "/demo/campaign-facial-treatment.mp4",
  campanha_image_url: image("clinic-treatment-room"),
  video_ativo: true,
  video_titulo: "Conheça o espaço",
  video_subtitulo: "Um vídeo ilustrativo de ambiente clínico para demonstrar como o conteúdo institucional aparece no site de uma cliente.",
  video_url: "/demo/institutional-clinic-interior.mp4",
  video_cta_label: "Agendar avaliação",
  video_cta_url: "#agendar",
};
