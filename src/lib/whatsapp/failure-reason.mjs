const RULES = [
  [/\(190\)|access token|token.*(expir|invalid)|OAuth/i, "A conexão com o WhatsApp perdeu a autorização. Conecte o número de novo."],
  [/\(131042\)|payment|billing/i, "Há uma pendência de pagamento na conta da Meta. Confira a forma de pagamento no Gerenciador do WhatsApp."],
  [/\(131026\)|undeliverable/i, "O número da cliente não pôde receber a mensagem. Confira se ele está certo e tem WhatsApp."],
  [/\((131048|131049|131056|130429|80007|4|17|32|613)\)|rate limit/i, "A Meta limitou os envios naquele momento."],
  [/\((131031|368)\)|account.*(locked|blocked|restricted)/i, "A Meta bloqueou ou limitou esta conta do WhatsApp. Confira os avisos no Gerenciador do WhatsApp."],
  [/template|modelo|\(1320\d\d\)/i, "O modelo da mensagem precisa de aprovação ou correção na Meta."],
  [/Conexão WhatsApp indisponível/i, "O WhatsApp estava desconectado na hora do envio."],
  [/\((131000|131016|1|2)\)|timeout|timed out|aborted|fetch failed|temporar/i, "O serviço da Meta não respondeu depois de várias tentativas."],
];

export function whatsappFailureReason(lastError) {
  const text = String(lastError || "");
  return RULES.find(([pattern]) => pattern.test(text))?.[1] || "Não foi possível enviar esta mensagem. Se acontecer de novo, fale com o suporte.";
}
