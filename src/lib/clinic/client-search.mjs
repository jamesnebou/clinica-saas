import { normalizeCrmEmail, normalizeCrmPhone } from "../crm/core.mjs";

function fold(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function digits(value) {
  return String(value || "").replace(/\D/g, "");
}

export function cleanClientSearch(value) {
  return String(Array.isArray(value) ? value[0] : value || "").trim().slice(0, 80);
}

export function matchesClientSearch(client, search) {
  const term = fold(cleanClientSearch(search));
  if (!term) return true;
  if ([client?.nome, client?.email].some((value) => fold(value).includes(term))) return true;
  const number = digits(term);
  return number.length >= 3 && !/[a-z]/.test(term)
    && [client?.telefone, client?.cpf].some((value) => digits(value).includes(number));
}

export function isSameContact(client, { telefone, email } = {}) {
  const phone = normalizeCrmPhone(telefone);
  const address = normalizeCrmEmail(email);
  return Boolean((phone && normalizeCrmPhone(client?.telefone) === phone) || (address && normalizeCrmEmail(client?.email) === address));
}
