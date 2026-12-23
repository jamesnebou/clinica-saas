import test from "node:test";
import assert from "node:assert/strict";
import { APICallError, generateText } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { generateChatReply } from "../src/lib/ai/chat-reply.mjs";
import { AI_TOTAL_TIMEOUT_MS, generationRetryOptions } from "../src/lib/ai/generation-retry.mjs";

const refusal = (statusCode) => new APICallError({ message: "refused", url: "https://example.invalid", requestBodyValues: {}, statusCode,
  responseHeaders: { "retry-after-ms": "1" }, isRetryable: statusCode === 429 || statusCode >= 500 });
const answer = {
  content: [{ type: "text", text: JSON.stringify({ message: "Tudo certo por aqui.", facts: [], screen: null }) }],
  finishReason: { unified: "stop", raw: "stop" }, warnings: [],
  usage: { inputTokens: { total: 1, noCache: 1 }, outputTokens: { total: 1, text: 1 } },
};

async function ask(outcomes) {
  let calls = 0;
  const logs = [];
  const { info, warn } = console;
  console.info = console.warn = (...args) => logs.push(args);
  const model = new MockLanguageModelV4({ doGenerate: async () => {
    const outcome = outcomes[Math.min(calls, outcomes.length - 1)];
    calls += 1;
    if (outcome instanceof Error) throw outcome;
    return outcome;
  } });
  try {
    const reply = await generateChatReply({ question: "Oi", context: {}, facts: [], model: "test/model", tenantHash: "opaque", environment: "test",
      generate: (options) => generateText({ ...options, model }) }).catch((error) => error);
    return { reply, calls, logs };
  } finally {
    Object.assign(console, { info, warn });
  }
}

test("a temporary refusal is retried and the person gets the answer", async () => {
  const { reply, calls } = await ask([refusal(429), refusal(429), answer]);
  assert.equal(reply.message, "Tudo certo por aqui.");
  assert.equal(calls, 3);
});

test("retries stop after two and the log keeps the rate limit cause", async () => {
  const { reply, calls, logs } = await ask([refusal(429)]);
  assert.equal(reply.message, "AI_UNAVAILABLE");
  assert.equal(calls, 3);
  assert.equal(logs[0][1].aiErrorCategory, "RATE_LIMIT");
});

test("errors that will not heal are not retried", async () => {
  for (const status of [400, 401, 402]) assert.equal((await ask([refusal(status)])).calls, 1, String(status));
});

test("all attempts share a single time limit", () => {
  assert.equal(AI_TOTAL_TIMEOUT_MS, 40_000);
  assert.equal(generationRetryOptions().abortSignal.aborted, false);
});
