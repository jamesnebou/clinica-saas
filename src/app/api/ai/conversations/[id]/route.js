import { withConversationStore } from "@/lib/ai/conversation-access";
import { noStoreJson } from "@/lib/security/public-antiabuse";

export const runtime = "nodejs";

export async function GET(request, { params }) {
  const { id } = await params;
  return withConversationStore(request, async ({ store, readable }) => {
    const conversation = store ? await store.open(id, await readable()) : null;
    return conversation ? noStoreJson({ conversation }) : noStoreJson({ error: "AI_NOT_FOUND" }, { status: 404 });
  });
}

export async function DELETE(request, { params }) {
  const { id } = await params;
  return withConversationStore(request, async ({ store }) => {
    await store?.remove(id);
    return noStoreJson({ ok: true });
  });
}
