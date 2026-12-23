// Recusas temporárias (429, 5xx) são refeitas pelo AI SDK após cerca de 2 s e 4 s, ou no prazo que o Gateway pedir.
// O teto vale para todas as tentativas juntas, para a pessoa não ficar esperando sem resposta.
export const AI_MAX_RETRIES = 2;
export const AI_TOTAL_TIMEOUT_MS = 40_000;

export function generationRetryOptions() {
  return { maxRetries: AI_MAX_RETRIES, abortSignal: AbortSignal.timeout(AI_TOTAL_TIMEOUT_MS) };
}
