const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Cada formulário financeiro nasce com uma chave. Enviar o mesmo formulário duas vezes repete a chave,
// e o banco devolve o lançamento já feito em vez de registrar outro.
export function newOperationKey() {
  return crypto.randomUUID();
}

export function operationKey(value) {
  const key = String(value || "").trim();
  if (!UUID.test(key)) throw new Error("Operação financeira inválida. Atualize a página e tente novamente.");
  return key.toLowerCase();
}
