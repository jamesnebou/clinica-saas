const REOPEN_WINDOW_MS = 12 * 60 * 60 * 1000;

export function sameMoment(left, right) {
  return Boolean(left && right) && Date.parse(left) === Date.parse(right);
}

// Decide qual conversa salva mostrar ao entrar na tela: a aberta, se o servidor tiver algo mais novo,
// ou a última, se for recente e a pessoa não tiver pedido uma nova.
export function pickConversationToOpen({ conversations, active, allowLatest, now = Date.now() }) {
  if (active?.id) {
    const saved = conversations.find((item) => item.id === active.id);
    return saved && !sameMoment(saved.updatedAt, active.updatedAt) ? saved.id : null;
  }
  const [last] = conversations;
  return allowLatest && last && now - Date.parse(last.updatedAt) < REOPEN_WINDOW_MS ? last.id : null;
}
