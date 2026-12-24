import { ActionButton, ConfirmActionForm } from "@/components/app-shell/form-buttons";
import { Bell, Send, XCircle } from "lucide-react";
import { requireInternalAdmin } from "@/lib/auth/session";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { loadAdminAnnouncementReads } from "@/lib/announcements/admin-service";
import { groupClinicReadReceipts } from "@/lib/announcements/validation.mjs";
import { bahiaDateKey } from "@/lib/admin/growth-core.mjs";
import { AnnouncementForm } from "./announcement-form";
import {
  createSystemAnnouncementAction,
  publishSystemAnnouncementAction,
  archiveSystemAnnouncementAction,
} from "./actions";

export const metadata = { title: "Comunicados | NexaWi Clínicas" };

function statusOf(item, now) {
  if (item.archived_at) return "Encerrado";
  if (item.published_at && item.expires_at && Date.parse(item.expires_at) <= now) return "Prazo terminado";
  if (item.published_at) return "Publicado";
  return "Rascunho";
}

export default async function AdminComunicadosPage({ searchParams }) {
  await requireInternalAdmin();
  const params = await searchParams;
  const now = new Date().getTime();
  const { data: announcements, error } = await supabaseAdmin.from("system_announcements")
    .select("id, title, body, created_at, published_at, archived_at, kind, image_url, expires_at")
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
        <p className="mt-2 max-w-2xl text-sm text-neutral-600">Publique um popup com imagem ou uma faixa de texto. Cada pessoa vê até confirmar, e depois não aparece mais para ela.</p>
      </header>

      {params?.ok ? <p role="status" className="border-l-4 border-emerald-600 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">Comunicado {params.ok === "rascunho" ? "salvo como rascunho" : params.ok === "publicado" ? "publicado" : "encerrado"}.</p> : null}
      {params?.erro ? <p role="alert" className="border-l-4 border-red-600 bg-red-50 px-4 py-3 text-sm text-red-800">{params.erro === "imagem" ? "Não foi possível usar esta imagem. Envie JPG, PNG ou WebP de até 4 MB." : "Não foi possível concluir. Confira o título, a mensagem e a data e tente de novo."}</p> : null}
      {error ? <p role="alert" className="border-l-4 border-amber-600 bg-amber-50 px-4 py-3 text-sm text-amber-900">Comunicados indisponíveis. A estrutura do banco precisa estar pronta antes da publicação.</p> : null}

      <section className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(280px,0.9fr)]">
        <AnnouncementForm key={params?.ok || "novo"} action={createSystemAnnouncementAction} today={bahiaDateKey(now)} defaultUntil={bahiaDateKey(now + 3 * 86_400_000)} />

        <div className="min-w-0">
          <h2 className="text-lg font-semibold">Últimos comunicados</h2>
          <div className="mt-4 space-y-4">
            {!announcements?.length && !error ? <p className="text-sm text-neutral-500">Nenhum comunicado criado.</p> : null}
            {(announcements || []).map((item) => (
              <article key={item.id} className="rounded-md border border-neutral-200 bg-white p-4">
                <div className="flex items-start justify-between gap-3"><h3 className="font-semibold">{item.title}</h3><span className="shrink-0 text-xs text-neutral-500">{statusOf(item, now)}</span></div>
                <p className="mt-1 text-sm text-neutral-500">{item.kind === "popup" ? "Popup na tela" : "Faixa no topo"}{item.expires_at ? `, até ${new Date(item.expires_at).toLocaleDateString("pt-BR", { timeZone: "America/Bahia" })}` : ""}</p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {item.image_url ? <img src={item.image_url} alt="Imagem do comunicado" loading="lazy" className="mt-3 max-h-64 rounded-md" /> : null}
                {item.body ? <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-neutral-600">{item.body}</p> : null}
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
                    <ConfirmActionForm action={publishSystemAnnouncementAction} message={`Publicar "${item.title}" para todas as clientes agora?`}><input type="hidden" name="id" value={item.id} /><ActionButton type="submit" className="inline-flex h-9 items-center gap-2 rounded-md bg-[#aa4b06] px-3 text-xs font-semibold text-white"><Send size={14} />Publicar</ActionButton></ConfirmActionForm>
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
