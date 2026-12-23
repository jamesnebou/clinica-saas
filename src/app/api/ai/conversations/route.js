import { withConversationStore } from "@/lib/ai/conversation-access";
import { noStoreJson } from "@/lib/security/public-antiabuse";

export const runtime = "nodejs";

export async function GET(request) {
  return withConversationStore(request, async ({ store, readable }) => noStoreJson(store
    ? { enabled: true, conversations: await store.list(await readable()) }
    : { enabled: false, conversations: [] }));
}

export async function DELETE(request) {
  return withConversationStore(request, async ({ store }) => {
    await store?.removeAll();
    return noStoreJson({ ok: true });
  });
}
