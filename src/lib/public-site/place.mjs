// Salão, manicure, maquiadora e estética não se veem como "clínica". As áreas da saúde continuam com a palavra.
// Use só em textos fixos do sistema, nunca no que a própria pessoa escreveu.
const BEAUTY = [
  [/^A clínica$/, "O espaço"],
  [/^Clínica$/, "Nosso espaço"],
  [/Área da clínica/, "Área da equipe"],
  [/Depoimentos da clínica/, "Depoimentos de clientes"],
  [/Conheça a clínica/, "Conheça o nosso espaço"],
  [/chegar até a clínica/, "chegar até o espaço"],
  [/A equipe da clínica/, "A equipe"],
  [/contato da clínica/, "contato da equipe"],
  [/Espaço da clínica/, "Nosso espaço"],
  [/clínica sem atendimento/i, "Sem atendimento"],
  [/\bda clínica/g, "do espaço"],
  [/\bdesta clínica/g, "deste espaço"],
  [/\bna clínica/g, "no espaço"],
  [/\bpela clínica/g, "pela equipe"],
  [/\ba clínica/g, "a equipe"],
  [/\bA clínica/g, "A equipe"],
];

export function placeText(text, segment) {
  if (segment && segment !== "estetica") return text;
  return BEAUTY.reduce((result, [pattern, replacement]) => result.replace(pattern, replacement), text);
}
