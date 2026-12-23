// Todos os visitantes usam a mesma clínica demo: só uma restauração pode rodar por vez.
// A vez fica registrada em metadata.demo_reset da clínica demo, porque as aberturas simultâneas
// chegam em servidores diferentes e não compartilham memória.
export const DEMO_RESET_LEASE_MS = 65_000; // maior que a duração máxima das rotas do demo (60 s)
export const DEMO_RESET_REUSE_MS = 15_000;
export const DEMO_RESET_MAX_WAIT_MS = 25_000;
export const DEMO_RESET_POLL_MS = 500;

const time = (value) => { const parsed = Date.parse(value || ""); return Number.isFinite(parsed) ? parsed : 0; };

// mode "visit": abrir o demo aproveita uma restauração que acabou de terminar.
// mode "restore": o botão Restaurar só aproveita a que começou depois do pedido, pois ela já apaga tudo o que veio antes.
export function decideDemoReset(lease, { now, requestedAt, mode = "visit" }) {
  if (lease?.status === "running" && now - time(lease.started_at) < DEMO_RESET_LEASE_MS) return "wait";
  if (lease?.status === "done") {
    const reusable = mode === "restore"
      ? time(lease.started_at) >= requestedAt
      : time(lease.finished_at) >= requestedAt || now - time(lease.finished_at) < DEMO_RESET_REUSE_MS;
    if (reusable) return "reuse";
  }
  return "claim";
}

// claim(anterior, nova) precisa ser atômico: devolve null se outra abertura pegou a vez antes.
export async function runSharedDemoReset({
  mode = "visit", readLease, claim, execute, settle, onSettleError = () => {},
  now = Date.now, sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)), createToken = () => crypto.randomUUID(),
}) {
  const requestedAt = now();
  for (;;) {
    const current = await readLease();
    const decision = decideDemoReset(current, { now: now(), requestedAt, mode });
    if (decision === "reuse") return { status: "reused" };

    if (decision === "claim") {
      const lease = { token: createToken(), status: "running", started_at: new Date(now()).toISOString() };
      const claimed = await claim(current, lease);
      if (claimed) {
        const finish = async (status) => {
          try { await settle({ ...lease, status, finished_at: new Date(now()).toISOString() }); }
          catch (error) { onSettleError(error); } // a vez expira sozinha
        };
        try {
          const result = await execute(claimed);
          await finish("done");
          return { status: "executed", result };
        } catch (error) {
          await finish("failed");
          throw error;
        }
      }
    }

    if (now() - requestedAt >= DEMO_RESET_MAX_WAIT_MS) return { status: "timeout" };
    await sleep(DEMO_RESET_POLL_MS);
  }
}
