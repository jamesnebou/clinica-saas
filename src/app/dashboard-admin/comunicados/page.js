import { ActionButton } from "@/components/app-shell/form-buttons";
import { Bell, Send, SquarePen, XCircle } from "lucide-react";
import { requireInternalAdmin } from "@/lib/auth/session";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { loadAdminAnnouncementReads } from "@/lib/announcements/admin-service";
import { groupClinicReadReceipts } from "@/lib/announcements/validation.mjs";
import {
  createSystemAnnouncementAction,
  publishSystemAnnouncementAction,
  archiveSystemAnnouncementAction,
} from "./actions";

export const metadata = { title: "Comunicados | NexaWi Clínicas" };

function statusOf(item) {
  if (item.archived_at) return "Encerrado";
  if (item.published_at) return "Publicado";
  return "Rascunho";
}

export default async function AdminComunicadosPage({ searchParams }) {
  await requireInternalAdmin();
  const params = await searchParams;
  const { data: announcements, error } = await supabaseAdmin.from("system_announcements")
    .select("id, title, body, created_at, published_at, archived_at")
    .order("created_at", { ascending: false })
    .limit(50);
  const receipts = error ? { entries: [], truncated: false, error: null } : await loadAdminAnnouncementReads({
    announcementIds: (announcements || []).map((item) => item.id),
  });
  const readsByAnnouncement = groupClinicReadReceipts(receipts.entries);

  return (
    <div className="space-y-8">
      <header className="border-b border-neutral-200 pb-5">
        <div className="flex items-center gap-2 text-[#aa4b06]"><Bell size={18} /><span className="text-sm font-semibold">Comunicação com as clínicas</span></div>
        <h1 className="mt-2 text-2xl font-bold">Comunicados importantes</h1>
        <p className="mt-2 max-w-2xl text-sm text-neutral-600">Publique avisos no topo do sistema. Cada pessoa confirma a leitura; fechar a janela não remove o aviso.</p>
      </header>

      {params?.ok ? <p role="status" className="border-l-4 border-emerald-600 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">Comunicado {params.ok === "rascunho" ? "salvo como rascunho" : params.ok === "publicado" ? "publicado" : "encerrado"}.</p> : null}
      {params?.erro ? <p role="alert" className="border-l-4 border-red-600 bg-red-50 px-4 py-3 text-sm text-red-800">Não foi possível concluir a operação. Confira o conteúdo e tente novamente.</p> : null}
      {error ? <p role="alert" className="border-l-4 border-amber-600 bg-amber-50 px-4 py-3 text-sm text-amber-900">Comunicados indisponíveis. A estrutura do banco precisa estar pronta antes da publicação.</p> : null}

      <section className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(280px,0.9fr)]">
        <form action={createSystemAnnouncementAction} className="space-y-4">
          <div className="flex items-center gap-2"><SquarePen size={18} /><h2 className="text-lg font-semibold">Novo comunicado</h2></div>
          <label className="block text-sm font-medium" htmlFor="announcement-title">Título</label>
          <input id="announcement-title" name="title" minLength={4} maxLength={120} required placeholder="Mensagem importante para o seu sistema" className="h-11 w-full rounded-md border border-neutral-300 bg-white px-3 text-sm" />
          <label className="block text-sm font-medium" htmlFor="announcement-body">Mensagem</label>
          <textarea id="announcement-body" name="body" minLength={10} maxLength={3000} required rows={7} placeholder="Explique a novidade, o prazo e o que a clínica precisa saber." className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm leading-6" />
          <p className="text-xs text-neutral-500">Texto simples. O rascunho não aparece para as clínicas até ser publicado.</p>
          <ActionButton type="submit" className="h-10 rounded-md bg-neutral-900 px-4 text-sm font-semibold text-white">Salvar rascunho</ActionButton>
        </form>

        <div className="min-w-0">
          <h2 className="text-lg font-semibold">Últimos comunicados</h2>
          <div className="mt-4 space-y-4">
            {!announcements?.length && !error ? <p className="text-sm text-neutral-500">Nenhum comunicado criado.</p> : null}
            {(announcements || []).map((item) => (
              <article key={item.id} className="rounded-md border border-neutral-200 bg-white p-4">
                <div className="flex items-start justify-between gap-3"><h3 className="font-semibold">{item.title}</h3><span className="shrink-0 text-xs text-neutral-500">{statusOf(item)}</span></div>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-neutral-600">{item.body}</p>
                {item.published_at ? (
                  <div className="mt-4 border-t border-neutral-200 pt-3 text-sm">
                    <p className="font-semibold text-neutral-800">Confirmação das clínicas</p>
                    {receipts.error ? <p className="mt-1 text-amber-800">Não foi possível carregar as confirmações.</p> : (
                      <>
                        <p className="mt-1 text-neutral-600">
                          {receipts.truncated ? "Lista parcial de clínicas com leitura confirmada" : `${readsByAnnouncement.get(item.id)?.size || 0} clínica(s) com leitura confirmada por ao menos uma pessoa`}.
                        </p>
                        <ul className="mt-2 space-y-1 text-neutral-600">
                          {[...(readsByAnnouncement.get(item.id)?.values() || [])].slice(0, 5).map((read) => (
                            <li key={read.clinica_id}>{read.clinicName} · {new Date(read.confirmed_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" })}</li>
                          ))}
                        </ul>
                        {(readsByAnnouncement.get(item.id)?.size || 0) > 5 ? (
                          <details className="mt-2 text-neutral-600"><summary className="cursor-pointer font-medium">Ver demais clínicas</summary>
                            <ul className="mt-2 space-y-1">
                              {[...readsByAnnouncement.get(item.id).values()].slice(5).map((read) => (
                                <li key={read.clinica_id}>{read.clinicName} · {new Date(read.confirmed_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" })}</li>
                              ))}
                            </ul>
                          </details>
                        ) : null}
                        {receipts.truncated ? <p className="mt-2 text-xs text-amber-800">Lista parcial: exibindo as confirmações mais recentes.</p> : null}
                      </>
                    )}
                  </div>
                ) : null}
                <div className="mt-4 flex gap-2">
                  {!item.published_at && !item.archived_at ? (
                    <form action={publishSystemAnnouncementAction}><input type="hidden" name="id" value={item.id} /><ActionButton type="submit" className="inline-flex h-9 items-center gap-2 rounded-md bg-[#aa4b06] px-3 text-xs font-semibold text-white"><Send size={14} />Publicar</ActionButton></form>
                  ) : null}
                  {item.published_at && !item.archived_at ? (
                    <form action={archiveSystemAnnouncementAction}><input type="hidden" name="id" value={item.id} /><ActionButton type="submit" className="inline-flex h-9 items-center gap-2 rounded-md border border-neutral-300 px-3 text-xs font-semibold"><XCircle size={14} />Encerrar</ActionButton></form>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
