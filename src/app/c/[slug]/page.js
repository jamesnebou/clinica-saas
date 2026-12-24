import { Fragment } from "react";
import { ArrowUpRight, CheckCircle2, ChevronDown, Clock, CreditCard, MapPin, MessageCircle, ShieldCheck, Sparkles } from "lucide-react";
import Image from "next/image";
import { notFound } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { PublicBookingForm } from "./booking-form";
import { PublicLeadForm } from "./lead-form";
import { PublicAnalyticsTracker } from "@/components/public-site/attribution-fields";
import { PublicMobileMenu } from "./mobile-menu";
import { SimpleTestimonialsSection } from "./simple-testimonials-section";
import { PlaceProvider } from "./place-context";
import { PublicScrollEffects } from "./scroll-effects";
import { PublicServicesSection } from "./services-section";
import { PublicStorefront } from "./store-cart";
import { availableProductStock } from "@/lib/store/config";
import { publicImageSrcSet, publicImageUrl } from "@/lib/public-image";
import { clinicTimeZone, describeSchedule } from "@/lib/clinic/schedule";
import { onlineBookingWindow, onlineProfessionals, professionalConfig } from "@/lib/clinic/booking-rules";
import { placeText } from "@/lib/public-site/place.mjs";
import { normalizeSectionOrder } from "@/lib/public-site/sections.mjs";
import { isValidSitePreviewToken } from "@/lib/public-site/preview-token.mjs";
import { getSegmentDefinition } from "@/lib/segments/registry";
import { getPrimaryClinicSegment } from "@/lib/segments/service";
import { selectPublicTestimonials } from "@/lib/public-testimonials.mjs";
import { simpleGoogleLinks } from "@/lib/google/simple-review-links.mjs";
import { isFullAccessClinic } from "@/lib/saas/plan-entitlements.mjs";
import { isDemoClinic } from "@/lib/demo/config";
import { deterministicDemoId } from "@/lib/demo/dataset.mjs";
import { DEMO_PROCEDURE_IMAGES, DEMO_PRODUCT_IMAGES, DEMO_PROFESSIONAL_IMAGES, DEMO_SITE_CONTENT } from "@/lib/demo/site-content.mjs";

export const dynamic = "force-dynamic";

function safeColor(value, fallback) {
  const color = String(value || "").trim();
  return /^#[0-9a-f]{6}$/i.test(color) ? color : fallback;
}

function googleEmbedUrl(clinic, site) {
  const mapsUrl = String(site.google_maps_url || "").trim();
  if (/^https:\/\/www\.google\.com\/maps\/embed/i.test(mapsUrl)) return mapsUrl;
  if (/^https:\/\/www\.google\.com\/maps/i.test(mapsUrl) && mapsUrl.includes("output=embed")) return mapsUrl;
  const address = [clinic.endereco, clinic.cidade, clinic.estado].filter(Boolean).join(", ");
  return `https://www.google.com/maps?q=${encodeURIComponent(address || clinic.nome)}&output=embed`;
}

function publicMedia(url) {
  const rawUrl = String(url || "").trim();
  if (!rawUrl) return { type: "empty" };
  if (/^\/[\w/-]+\.(mp4|webm|ogg)$/i.test(rawUrl)) return { type: "video", url: rawUrl, label: "Vídeo" };

  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.replace(/^www\./, "").toLowerCase();

    if (host === "youtube.com" || host === "m.youtube.com") {
      const videoId = parsed.searchParams.get("v") || parsed.pathname.match(/\/(?:embed|shorts|live)\/([^/?#]+)/)?.[1];
      if (videoId) return { type: "iframe", url: `https://www.youtube.com/embed/${videoId}`, label: "YouTube" };
    }

    if (host === "youtu.be") {
      const videoId = parsed.pathname.split("/").filter(Boolean)[0];
      if (videoId) return { type: "iframe", url: `https://www.youtube.com/embed/${videoId}`, label: "YouTube" };
    }

    if (host === "vimeo.com" || host === "player.vimeo.com") {
      const videoId = parsed.pathname.match(/\/(?:video\/)?(\d+)/)?.[1];
      if (videoId) return { type: "iframe", url: `https://player.vimeo.com/video/${videoId}`, label: "Vimeo" };
    }

    if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(parsed.pathname)) {
      return { type: "video", url: rawUrl, label: "Vídeo" };
    }

    if (/\.(png|jpe?g|webp|gif)(\?.*)?$/i.test(parsed.pathname)) {
      return { type: "image", url: rawUrl, label: "Imagem" };
    }

    return { type: "external", url: rawUrl, label: host.includes("instagram") ? "Instagram" : parsed.hostname };
  } catch {
    return { type: "external", url: rawUrl, label: "Mídia externa" };
  }
}

function PublicMediaFrame({ url, title, fallbackImageUrl }) {
  const media = publicMedia(url);

  if (media.type === "iframe") {
    return (
      <iframe
        src={media.url}
        title={title}
        className="h-full w-full border-0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowFullScreen
        loading="lazy"
      />
    );
  }

  if (media.type === "video") {
    return <video src={media.url} title={title} poster={fallbackImageUrl || undefined} className="h-full w-full object-cover" controls playsInline preload="metadata" />;
  }

  if (media.type === "image") {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={publicImageUrl(media.url, { width: 1200, quality: 72 })} srcSet={publicImageSrcSet(media.url, [640, 960, 1200], { quality: 72 })} sizes="(max-width: 1024px) 100vw, 50vw" alt={title} loading="lazy" decoding="async" className="h-full w-full object-cover" />
    );
  }

  if (media.type === "external") {
    return (
      <div className="flex min-h-[320px] flex-col items-center justify-center bg-white/[0.06] px-8 text-center">
        <p className="text-xs font-black uppercase tracking-[0.32em] text-[var(--clinic-accent)]">Mídia externa</p>
        <p className="mt-4 max-w-sm text-sm leading-6 text-white/66">
          {media.label} não permite abrir esse conteúdo dentro da página. Acesse pelo botão abaixo.
        </p>
        <a
          href={media.url}
          target="_blank"
          rel="noreferrer"
          className="mt-6 inline-flex rounded-full bg-[var(--clinic-accent)] px-5 py-3 text-sm font-black text-[#17130f]"
        >
          Abrir mídia
        </a>
      </div>
    );
  }

  if (fallbackImageUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={publicImageUrl(fallbackImageUrl, { width: 1200, quality: 72 })} srcSet={publicImageSrcSet(fallbackImageUrl, [640, 960, 1200], { quality: 72 })} sizes="(max-width: 1024px) 100vw, 50vw" alt={title} loading="lazy" decoding="async" className="h-[420px] w-full object-cover" />
    );
  }

  return <div className="flex min-h-[320px] items-center justify-center px-6 text-center text-sm text-white/56">Adicione a URL da mídia nas configurações.</div>;
}

function fallbackImage(label, dark = false) {
  const bg = dark ? "15120f" : "f5eee8";
  const fg = dark ? "ffffff" : "7a6258";
  return `https://placehold.co/1200x1500/${bg}/${fg}?text=${encodeURIComponent(label)}`;
}

function InstagramMark({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="3" y="3" width="18" height="18" rx="5" stroke="currentColor" strokeWidth="2" />
      <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="2" />
      <circle cx="17.5" cy="6.5" r="1.3" fill="currentColor" />
    </svg>
  );
}

function renderFormattedText(line) {
  return String(line || "").split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={index} className="font-black">{part.slice(2, -2)}</strong>;
    }

    if (part.startsWith("*") && part.endsWith("*")) {
      return <em key={index}>{part.slice(1, -1)}</em>;
    }

    return <Fragment key={index}>{part}</Fragment>;
  });
}

function RichText({ text, className = "" }) {
  const blocks = String(text || "").split(/\n{2,}/);

  return (
    <div className={className}>
      {blocks.map((block, blockIndex) => {
        const lines = block.split("\n").filter(Boolean);
        const isList = lines.length > 0 && lines.every((line) => line.trim().startsWith("- "));

        if (isList) {
          return (
            <ul key={blockIndex} className={`${blockIndex ? "mt-5" : ""} list-disc space-y-2 pl-5`}>
              {lines.map((line, lineIndex) => (
                <li key={lineIndex}>{renderFormattedText(line.trim().replace(/^- /, ""))}</li>
              ))}
            </ul>
          );
        }

        return (
          <p key={blockIndex} className={blockIndex ? "mt-5" : ""}>
            {lines.map((line, lineIndex) => (
              <Fragment key={`${blockIndex}-${lineIndex}`}>
                {lineIndex ? <br /> : null}
                {renderFormattedText(line)}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}

function isLeadPopupLink(value) {
  const normalized = String(value || "").trim().toLowerCase();
  return ["popup", "form", "formulario", "formulário", "lead", "modal", "contato", "#popup", "#form", "#formulario", "#formulário", "#lead", "#modal", "#contato"].includes(normalized);
}

function SectionHeading({ eyebrow, title, description, center = false, tone = "light" }) {
  const dark = tone === "dark";

  return (
    <div className={center ? "mx-auto max-w-3xl text-center" : "max-w-3xl"}>
      <p className={`text-xs font-bold uppercase tracking-[0.32em] ${dark ? "text-[var(--clinic-accent)]" : "text-[var(--clinic-primary)]"}`}>{eyebrow}</p>
      <h2 className={`mt-3 text-4xl font-semibold tracking-tight sm:text-5xl ${dark ? "text-white" : "text-[#181510]"}`}>{title}</h2>
      {description ? <p className={`mt-4 text-base leading-8 ${dark ? "text-white/68" : "text-neutral-600"}`}>{description}</p> : null}
    </div>
  );
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const { data } = await supabaseAdmin.from("clinicas").select("nome, slug, metadata").eq("slug", slug).maybeSingle();
  const site = isDemoClinic(data) && data.metadata?.demo_site_version !== 1 ? DEMO_SITE_CONTENT : data?.metadata?.site_publico || {};
  const segment = getSegmentDefinition(data?.metadata?.primary_segment || "estetica");
  const faviconSource = site.favicon_url || data?.metadata?.logo_url || "";
  const faviconUrl = publicImageUrl(faviconSource, { width: 128, height: 128, quality: 80, resize: "contain" });
  return {
    title: `${site.titulo_hero || data?.metadata?.brand_name || data?.nome || "Clínica"} | Agendamento`,
    robots: site.publicado === false ? { index: false, follow: false } : undefined,
    description: site.subtitulo_hero || `Conheça os ${segment.labels.procedimentos.toLocaleLowerCase("pt-BR")} e agende seu atendimento.`,
    icons: faviconUrl ? { icon: [{ url: faviconUrl }], shortcut: [{ url: faviconUrl }], apple: [{ url: faviconUrl }] } : undefined,
  };
}

export default async function PublicClinicPage({ params, searchParams }) {
  const { slug } = await params;
  const query = await searchParams;

  const { data: clinic, error } = await supabaseAdmin
    .from("clinicas")
    .select("id, nome, slug, telefone, email, endereco, cidade, estado, status, metadata, plan_entitlements_mode, plan_entitlements_version")
    .eq("slug", slug)
    .in("status", ["trial", "ativa", "inadimplente"])
    .maybeSingle();

  if (error) throw error;
  if (!clinic || (clinic.status === "inadimplente" && !isFullAccessClinic(clinic))) notFound();

  const meta = clinic.metadata || {};
  const demo = isDemoClinic(clinic);
  const site = demo && meta.demo_site_version !== 1 ? DEMO_SITE_CONTENT : demo ? {
    ...DEMO_SITE_CONTENT,
    ...Object.fromEntries(Object.entries(meta.site_publico || {}).filter(([, value]) => value !== "" && value !== null && value !== undefined && (!Array.isArray(value) || value.length > 0))),
  } : meta.site_publico || {};
  const lojinhaAtiva = site.lojinha_ativa !== false;
  const previewMode = site.publicado === false;
  if (previewMode && !isValidSitePreviewToken(query?.previa, clinic.id)) notFound();

  const primaryColor = safeColor(demo && meta.primary_color === "#ed7009" ? "#9b4000" : meta.primary_color, "#2e3a2d");
  const accentColor = safeColor(demo && meta.accent_color === "#111111" ? "#ffcc7a" : meta.accent_color, "#d99bae");
  const segment = await getPrimaryClinicSegment(clinic.id, supabaseAdmin);
  const terminology = segment.labels;
  const place = (value) => placeText(value, segment.slug);
  const procedimentoLower = terminology.procedimento.toLocaleLowerCase("pt-BR");
  const procedimentosLower = terminology.procedimentos.toLocaleLowerCase("pt-BR");
  const profissionalLower = terminology.profissional.toLocaleLowerCase("pt-BR");

  const [{ data: procedimentos = [] }, { data: profissionais = [] }, { data: produtos = [] }] = await Promise.all([
    supabaseAdmin
      .from("procedimentos")
      .select("id, nome, categoria, descricao, duracao_minutos, intervalo_minutos, preco, preco_promocional, cuidados_antes, cuidados_depois, sinal_percentual, sinal_valor, destaque_site, ordem_site, imagem_url")
      .eq("clinica_id", clinic.id)
      .eq("ativo", true)
      .eq("publicado_site", true)
      .order("destaque_site", { ascending: false })
      .order("ordem_site", { ascending: true })
      .order("preco", { ascending: true }),
    supabaseAdmin
      .from("profissionais")
      .select("id, nome, especialidade, observacoes")
      .eq("clinica_id", clinic.id)
      .eq("ativo", true)
      .order("nome", { ascending: true }),
    supabaseAdmin
      .from("produtos_clinica")
      .select("id, nome, sku, categoria, descricao, preco, estoque_atual, estoque_reservado, unidade, imagem_url")
      .eq("clinica_id", clinic.id)
      .eq("ativo", true)
      .eq("publicado_site", true)
      .gt("estoque_atual", 0)
      .order("categoria", { ascending: true })
      .order("nome", { ascending: true }),
  ]);

  const demoProcedureImagesById = demo ? new Map(Object.entries(DEMO_PROCEDURE_IMAGES).map(([key, url]) => [deterministicDemoId(clinic.id, `procedure:${key}`), url])) : null;
  const publicProcedures = (Array.isArray(procedimentos) ? procedimentos : []).map((item) => ({ ...item, imagem_url: item.imagem_url || demoProcedureImagesById?.get(item.id) || null }));
  const publicProfessionals = onlineProfessionals(meta, profissionais).map((item) => ({ ...item, imagem_url: demo ? DEMO_PROFESSIONAL_IMAGES[item.nome] || null : null }));
  const teamVisible = (meta.site_publico?.equipe_ativa ?? demo) && publicProfessionals.length > 0;
  const bookingProfessionals = publicProfessionals.map((item) => ({ id: item.id, nome: item.nome, procedimentos: professionalConfig(meta, item.id).procedimentos }));
  const bookingWindow = onlineBookingWindow({ metadata: meta, timeZone: clinicTimeZone(clinic) });
  const publicProducts = (Array.isArray(produtos) ? produtos : []).map((item) => ({ ...item, imagem_url: item.imagem_url || (demo ? DEMO_PRODUCT_IMAGES[item.sku] : null) || null }));

  const brandName = meta.brand_name || clinic.nome;
  const logoUrl = meta.logo_url || "";
  const whatsapp = String(clinic.telefone || "").replace(/\D/g, "");
  const schedule = meta.horario_funcionamento || {};
  const scheduleSummary = describeSchedule(schedule);
  const professionalName = site.nome_profissional || publicProfessionals[0]?.nome || brandName;
  const professionalBio = site.bio_profissional || publicProfessionals[0]?.observacoes || `Atendimento cuidadoso, escuta ativa e plano de ${procedimentoLower} alinhado às suas necessidades.`;
  const heroImage = site.hero_image_url || site.profissional_image_url || fallbackImage(brandName, true);
  const mobileHeroImage = site.hero_mobile_image_url || heroImage;
  const professionalImage = site.profissional_image_url || site.hero_image_url || fallbackImage(professionalName);
  const clinicPhotos = [site.clinica_foto_1, site.clinica_foto_2, site.clinica_foto_3].filter(Boolean);
  const gallery = clinicPhotos.length ? clinicPhotos : [heroImage, professionalImage, fallbackImage(place("Clínica"))];
  const address = [clinic.endereco, clinic.cidade, clinic.estado].filter(Boolean).join(" - ");
  const year = new Date().getFullYear();

  const { writeUrl, viewUrl } = simpleGoogleLinks(site);
  const googleReviews = { reviews: [] };
  const testimonials = selectPublicTestimonials(site, googleReviews);
  const showTestimonials = testimonials.length > 0 || Boolean(writeUrl || viewUrl);
  const faqItems = Array.isArray(site.faq_items)
    ? site.faq_items.filter((item) => String(item?.pergunta || "").trim() && String(item?.resposta || "").trim()).slice(0, 20)
    : [];
  const videoCtaUrl = String(site.video_cta_url || "").trim();
  const campaignCtaUrl = String(site.campanha_cta_url || "").trim();
  const campaignCtaHref = campaignCtaUrl || "popup";
  const videoCtaOpensLead = isLeadPopupLink(videoCtaUrl);
  const campaignCtaOpensLead = isLeadPopupLink(campaignCtaHref);

  const sections = {
    sobre: (
      <section id="sobre" className="public-section-soft mx-auto grid max-w-7xl gap-14 px-5 py-12 sm:px-8 sm:py-16 lg:grid-cols-[0.95fr_1.05fr] lg:items-center">
        <div className="relative">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={publicImageUrl(professionalImage, { width: 800, height: 1000, quality: 72 })} srcSet={publicImageSrcSet(professionalImage, [480, 640, 800], { aspectRatio: 0.8, quality: 72 })} sizes="(max-width: 1024px) 100vw, 46vw" alt={professionalName} loading="lazy" decoding="async" className="public-card-reveal public-reveal-left aspect-[4/5] w-full rounded-[2rem] object-cover shadow-[0_30px_86px_rgba(23,19,15,0.18)]" />
        </div>
        <div className="public-card-reveal public-reveal-right">
          <SectionHeading eyebrow="Sobre" title={professionalName} />
          <RichText text={professionalBio} className="mt-6 text-base leading-8 text-neutral-700" />
          <div className="mt-8 flex flex-wrap gap-3">
            {[site.credencial_1 || "Atendimento personalizado", site.credencial_2 || "Ambiente reservado", site.credencial_3 || `Acompanhamento após o ${procedimentoLower}`].map((item) => (
              <span key={item} className="inline-flex items-center gap-2 rounded-full border border-neutral-200 bg-white/60 px-4 py-2 text-sm font-semibold text-neutral-700 shadow-sm backdrop-blur">
                <CheckCircle2 size={16} className="text-[var(--clinic-primary)]" /> {item}
              </span>
            ))}
          </div>
        </div>
      </section>
    ),
    equipe: teamVisible ? (
        <section id="equipe" className="mx-auto max-w-7xl px-4 py-14 sm:py-20 sm:px-8">
          <SectionHeading eyebrow={demo ? "Equipe demonstrativa" : "Equipe"} title={demo ? "Conheça as profissionais" : "Conheça quem cuida de você"} description={demo ? "Perfis e retratos fictícios para mostrar como a equipe aparece no site de uma clínica." : ""} />
          <div className="mt-8 grid grid-cols-2 gap-3 sm:mt-10 sm:gap-5 lg:grid-cols-3">
            {publicProfessionals.map((professional) => (
              <article key={professional.id} className="min-w-0 overflow-hidden rounded-lg max-sm:last:odd:col-span-2 max-sm:last:odd:w-[calc(50%-0.375rem)] max-sm:last:odd:justify-self-center bg-white shadow-[0_14px_42px_rgba(23,19,15,0.08)]">
                <div className="demo-professional-photo">
                  {professional.imagem_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={professional.imagem_url} alt={`Retrato ilustrativo de ${professional.nome}`} loading="lazy" decoding="async" className="aspect-[4/5] w-full object-cover" />
                  ) : (
                    <div aria-hidden="true" className="flex aspect-[4/5] w-full items-center justify-center bg-[color-mix(in_srgb,var(--clinic-primary)_10%,white)] text-4xl font-black text-[var(--clinic-primary)] sm:text-5xl">
                      {String(professional.nome || "").trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0].toLocaleUpperCase("pt-BR")).join("") || "?"}
                    </div>
                  )}
                </div>
                <div className="p-3 sm:p-5"><h3 className="break-words text-sm font-bold text-[#181510] sm:text-lg">{professional.nome}</h3><p className="mt-1 break-words text-xs text-neutral-600 sm:text-sm">{professional.especialidade}</p></div>
              </article>
            ))}
          </div>
        </section>
      ) : null,
    campanha: site.campanha_ativa ? (
        <section className="site-campaign-section px-5 py-16 text-white sm:px-8 sm:py-24">
          <div className="relative mx-auto max-w-7xl">
            <div className="mb-8 flex items-center gap-4 border-b border-white/20 pb-5 text-[11px] font-bold uppercase tracking-[0.22em] text-white/70">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--clinic-accent)]" />
              <span>Em exibição</span>
              <span className="ml-auto hidden text-white/40 sm:inline">{brandName}</span>
            </div>
            <div className="grid gap-10 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] lg:items-center lg:gap-14">
              <div className="public-card-reveal public-reveal-left lg:py-8">
                <SectionHeading eyebrow="Campanha" title={site.campanha_titulo || `${terminology.procedimento} em campanha`} description={site.campanha_subtitulo || "Uma condição especial para iniciar seu cuidado com orientação profissional."} tone="dark" />
                <RichText text={site.campanha_texto || place("Destaque aqui o produto, serviço ou protocolo que a clínica deseja vender mais neste momento.")} className="mt-6 text-base leading-8 text-white/70" />
                <a href={campaignCtaHref} data-lead-popup={campaignCtaOpensLead ? "true" : undefined} className="mt-8 inline-flex items-center gap-3 rounded-md bg-white px-6 py-3.5 text-sm font-bold text-[#17130f] transition hover:bg-[#e8f0ec]">
                  {site.campanha_cta_label || "Quero saber mais"} <ArrowUpRight size={18} aria-hidden="true" />
                </a>
              </div>
              <div className="public-card-reveal public-reveal-right min-w-0">
                <div className="site-video-frame aspect-video overflow-hidden rounded-lg">
                  <PublicMediaFrame url={site.campanha_media_url} title={site.campanha_titulo || "Campanha"} fallbackImageUrl={site.campanha_image_url || heroImage} />
                </div>
                <p className="mt-3 text-right text-[11px] font-bold uppercase tracking-[0.2em] text-white/50">Vídeo de campanha</p>
              </div>
            </div>
          </div>
        </section>
      ) : null,
    clinica: (
      <section className="public-section-warm mx-auto max-w-7xl px-5 py-24 sm:px-8">
        <SectionHeading eyebrow={place("A clínica")} title="Ambiente pensado para acolher, cuidar e transformar" description="O nosso espaço foi feito para o seu conforto e aconchego, com ambientes pensados para bem-estar, privacidade e segurança." center />
        <div className="mt-10 grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={publicImageUrl(gallery[0], { width: 960, height: 700, quality: 72 })} srcSet={publicImageSrcSet(gallery[0], [480, 720, 960], { aspectRatio: 1.37, quality: 72 })} sizes="(max-width: 1024px) 100vw, 58vw" alt={place("Espaço da clínica")} loading="lazy" decoding="async" className="public-card-reveal public-reveal-left h-[460px] w-full rounded-[2rem] object-cover shadow-[0_24px_70px_rgba(23,19,15,0.16)]" />
          <div className="grid gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={publicImageUrl(gallery[1], { width: 720, height: 440, quality: 70 })} srcSet={publicImageSrcSet(gallery[1], [420, 560, 720], { aspectRatio: 1.64, quality: 70 })} sizes="(max-width: 1024px) 100vw, 40vw" alt={place("Espaço da clínica")} loading="lazy" decoding="async" className="public-card-reveal public-reveal-right h-[222px] w-full rounded-[2rem] object-cover shadow-[0_20px_54px_rgba(23,19,15,0.12)]" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={publicImageUrl(gallery[2], { width: 720, height: 440, quality: 70 })} srcSet={publicImageSrcSet(gallery[2], [420, 560, 720], { aspectRatio: 1.64, quality: 70 })} sizes="(max-width: 1024px) 100vw, 40vw" alt="Atendimento" loading="lazy" decoding="async" className="public-card-reveal public-reveal-up h-[222px] w-full rounded-[2rem] object-cover shadow-[0_20px_54px_rgba(23,19,15,0.12)]" />
          </div>
        </div>
      </section>
    ),
    servicos: (
      <PublicServicesSection procedimentos={publicProcedures} terminology={terminology} />
    ),
    loja: lojinhaAtiva && publicProducts.length ? <PublicStorefront slug={clinic.slug} products={publicProducts.map((produto) => ({ ...produto, estoque_disponivel: availableProductStock(produto) }))} recoveryToken={query?.carrinho || ""} /> : null,
    depoimentos: showTestimonials ? <SimpleTestimonialsSection testimonials={testimonials} writeUrl={writeUrl} viewUrl={viewUrl} clientLabel={terminology.clientes.toLocaleLowerCase("pt-BR")} /> : null,
    video: site.video_ativo ? (
        <section className="site-video-section px-5 py-16 sm:px-8 sm:py-24">
          <div className="relative mx-auto max-w-7xl">
            <div className="public-card-reveal public-reveal-up flex flex-col gap-8 border-b border-[#273d38]/20 pb-8 lg:flex-row lg:items-end lg:justify-between">
              <SectionHeading eyebrow={place("Por dentro da clínica")} title={site.video_titulo || place("Conheça a clínica")} description={site.video_subtitulo || "Veja de perto a estrutura, a abordagem e os cuidados que tornam a experiência mais segura e personalizada."} />
              <a href={videoCtaUrl || "#agendar"} data-lead-popup={videoCtaOpensLead ? "true" : undefined} className="inline-flex shrink-0 items-center justify-center gap-3 self-start rounded-md bg-[#18352e] px-6 py-3.5 text-sm font-bold text-white transition hover:bg-[#285044] lg:self-auto">
                {site.video_cta_label || "Agendar avaliação"} <ArrowUpRight size={18} aria-hidden="true" />
              </a>
            </div>
            <div className="public-card-reveal public-reveal-up site-video-frame mt-9 aspect-video overflow-hidden rounded-lg">
              <PublicMediaFrame url={site.video_url} title={site.video_titulo || brandName} fallbackImageUrl={site.clinica_foto_2 || heroImage} />
            </div>
            <div className="mt-4 flex items-center justify-between gap-4 text-[11px] font-bold uppercase tracking-[0.2em] text-[#38534b]">
              <span>Vídeo institucional</span><span className="max-w-[55%] truncate text-right">{brandName}</span>
            </div>
          </div>
        </section>
      ) : null,
    faq: site.faq_ativo !== false && faqItems.length ? (
        <section id="faq" className="public-section-warm px-5 py-24 sm:px-8">
          <div className="mx-auto max-w-4xl">
            <SectionHeading
              eyebrow="FAQ"
              title={site.faq_titulo || "Dúvidas frequentes"}
              description={site.faq_subtitulo || "Encontre respostas para as perguntas mais comuns antes de reservar seu atendimento."}
              center
            />
            <div className="mt-10 grid gap-3">
              {faqItems.map((item, index) => (
                <details key={`${item.pergunta}-${index}`} className="public-card-reveal public-reveal-up group rounded-[1.35rem] border border-white/75 bg-white/75 px-5 shadow-[0_16px_40px_rgba(23,19,15,0.07)] backdrop-blur sm:px-6">
                  <summary className="flex min-h-20 cursor-pointer list-none items-center justify-between gap-5 py-5 text-left font-black text-neutral-950 marker:hidden">
                    <span>{item.pergunta}</span>
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--clinic-primary)_10%,white)] text-[var(--clinic-primary)] transition duration-300 group-open:rotate-180"><ChevronDown size={18} /></span>
                  </summary>
                  <p className="whitespace-pre-line border-t border-neutral-200 pb-6 pt-5 text-sm leading-7 text-neutral-600">{item.resposta}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      ) : null,
    agendar: (
      <section id="agendar" className="public-booking-section mx-auto grid max-w-7xl gap-8 px-5 py-24 sm:px-8 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="public-card-reveal public-reveal-left public-hover-card rounded-[1.75rem] border border-white/70 bg-white/72 p-7 shadow-[0_20px_54px_rgba(20,18,15,0.09)] backdrop-blur">
          <SectionHeading eyebrow="Agendamento" title="Reserve seu horário" description={`Escolha ${procedimentoLower}, ${profissionalLower} e horário. ${place("A disponibilidade é validada com a agenda real da clínica.")}`} />
          <div className="mt-8 space-y-4 text-sm text-neutral-700">
            <p className="flex gap-3"><Clock size={18} className="text-[var(--clinic-primary)]" /> {scheduleSummary ? `Atendimento: ${scheduleSummary}, conforme disponibilidade.` : place("Consulte a clínica sobre os horários de atendimento.")}</p>
            <p className="flex gap-3"><CreditCard size={18} className="text-[var(--clinic-primary)]" /> Quando houver sinal, você será direcionado para um checkout seguro.</p>
            <p className="flex gap-3"><ShieldCheck size={18} className="text-[var(--clinic-primary)]" /> {place("Seus dados entram na agenda da clínica automaticamente.")}</p>
            {address ? <p className="flex gap-3"><MapPin size={18} className="text-[var(--clinic-primary)]" /> {address}</p> : null}
          </div>
        </div>

        <div className="public-card-reveal public-reveal-right">
          <PublicBookingForm slug={clinic.slug} procedimentos={procedimentos} profissionais={bookingProfessionals} query={query} timeZone={clinicTimeZone(clinic)} firstDate={bookingWindow.firstDate} lastDate={bookingWindow.lastDate} previewMode={previewMode} terminology={terminology} primaryColor={primaryColor} accentColor={accentColor} />
        </div>
      </section>
    ),
    localizacao: (
      <section id="localizacao" className="public-section-soft mx-auto grid max-w-7xl gap-8 px-5 py-24 sm:px-8 lg:grid-cols-[0.85fr_1.15fr] lg:items-center">
        <div className="public-card-reveal public-reveal-left public-hover-card rounded-[2rem] border border-white/70 bg-white/72 p-7 shadow-[0_20px_54px_rgba(20,18,15,0.08)] backdrop-blur">
          <SectionHeading eyebrow="Localização" title="Como chegar?" description={place("Use o mapa para chegar até a clínica ou fale com a equipe pelo WhatsApp antes do atendimento.")} />
          <div className="mt-8 space-y-4 text-sm leading-7 text-neutral-700">
            {address ? <p className="flex gap-3"><MapPin size={19} className="mt-1 shrink-0 text-[var(--clinic-primary)]" /> <span>{address}</span></p> : null}
            {clinic.telefone ? <p className="flex gap-3"><MessageCircle size={19} className="mt-1 shrink-0 text-[var(--clinic-primary)]" /> <span>{clinic.telefone}</span></p> : null}
            {clinic.email ? <p className="flex gap-3"><ShieldCheck size={19} className="mt-1 shrink-0 text-[var(--clinic-primary)]" /> <span>{clinic.email}</span></p> : null}
          </div>
          <div className="mt-8 flex flex-wrap gap-3">
            {site.google_maps_url ? <a href={site.google_maps_url} target="_blank" className="rounded-full bg-[var(--clinic-primary)] px-5 py-3 text-sm font-bold text-white">Abrir no Google Maps</a> : null}
            {whatsapp ? <a href={`https://wa.me/55${whatsapp}`} target="_blank" className="rounded-full border border-neutral-300 bg-white/70 px-5 py-3 text-sm font-bold text-neutral-900">Chamar no WhatsApp</a> : null}
          </div>
        </div>
        <div className="public-card-reveal public-reveal-right overflow-hidden rounded-[2rem] border border-white/70 bg-white/70 shadow-[0_24px_70px_rgba(23,19,15,0.12)] backdrop-blur">
          <iframe src={googleEmbedUrl(clinic, site)} title={`Mapa ${brandName}`} loading="lazy" className="h-[460px] w-full border-0" referrerPolicy="no-referrer-when-downgrade" />
        </div>
      </section>
    ),
  };

  return (
    <PlaceProvider segment={segment.slug}>
    <main
      className="public-site-shell min-h-screen overflow-hidden text-[#17130f]"
      style={{
        "--clinic-primary": primaryColor,
        "--clinic-accent": accentColor,
        background: "fixed radial-gradient(circle at 8% 0%, color-mix(in srgb, var(--clinic-accent) 20%, transparent), transparent 34rem), fixed radial-gradient(circle at 96% 12%, color-mix(in srgb, var(--clinic-primary) 16%, transparent), transparent 30rem), linear-gradient(145deg, #fffaf5 0%, #f3eee7 45%, #ebe5dc 100%)",
      }}
    >
      <PublicScrollEffects />
      {previewMode ? <div role="status" className="relative z-[90] bg-amber-300 px-5 py-3 text-center text-sm font-bold text-neutral-950">Pré-visualização: este site ainda não está publicado. Os formulários ficam desligados e o link vale por 24 horas.</div> : null}
      <header className="public-site-header relative z-[80] border-b border-white/20 bg-[#17130f]/70 px-5 py-4 text-white sm:px-8">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-5">
          <a href="#topo" className="flex min-w-0 items-center gap-3">
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={publicImageUrl(logoUrl, { width: 96, height: 96, quality: 76, resize: "contain" })} alt={`Logo ${brandName}`} width="40" height="40" decoding="async" className="h-10 w-10 rounded-full object-contain" />
            ) : (
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/12"><Sparkles size={19} /></span>
            )}
            <span className="truncate text-xs font-bold uppercase tracking-[0.28em]">{demo ? <><span className="sm:hidden">NexaWi Demo</span><span className="hidden sm:inline">{brandName}</span></> : brandName}</span>
          </a>
          <nav className="hidden items-center gap-5 text-sm font-semibold text-white/78 lg:flex">
            <a href="#sobre">Sobre</a>
            {teamVisible ? <a href="#equipe">Equipe</a> : null}
            <a href="#servicos">Serviços</a>
            {lojinhaAtiva ? <a href="#loja">Lojinha</a> : null}
            {showTestimonials ? <a href="#depoimentos">Depoimentos</a> : null}
            <a href="#localizacao">Localização</a>
            <a href="popup">Quero saber mais</a>
          </nav>
          <div className="flex items-center gap-2 pr-16 lg:pr-0">
            <a href="/login-cliente" className="hidden rounded-full border border-white/20 px-4 py-2 text-xs font-bold text-white/60 transition hover:bg-white/10 hover:text-white sm:inline-flex">{place("Área da clínica")}</a>
            <a href="#agendar" className="hidden rounded-full bg-white px-5 py-2.5 text-sm font-bold text-[#17130f] lg:inline-flex">Agendar</a>
            {lojinhaAtiva && publicProducts.length ? <div id="public-cart-slot" className="flex shrink-0 items-center" /> : null}
          </div>
        </div>
      </header>

      <section id="topo" className="relative flex min-h-[min(42rem,calc(100svh-9rem))] items-start justify-center px-5 pb-16 pt-10 text-center text-white sm:min-h-[min(44rem,calc(100svh-9rem))] sm:items-center sm:px-8 sm:py-20">
        <picture className="absolute inset-0">
          <source
            media="(max-width: 639px)"
            srcSet={publicImageSrcSet(mobileHeroImage, [480, 640, 828], { quality: 70 }) || publicImageUrl(mobileHeroImage, { width: 828, quality: 70 })}
            sizes="100vw"
          />
          <img src={publicImageUrl(heroImage, { width: 1280, quality: 70 })} srcSet={publicImageSrcSet(heroImage, [640, 960, 1280, 1600], { quality: 70 })} sizes="100vw" alt={brandName} fetchPriority="high" decoding="async" className="h-full w-full object-cover" />
        </picture>
        <div className="absolute inset-0 bg-[#17130f]/55" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_34%,transparent_0%,rgba(0,0,0,0.48)_72%)] sm:bg-[radial-gradient(circle_at_50%_42%,transparent_0%,rgba(0,0,0,0.48)_72%)]" />
        <div className="relative z-10 mx-auto max-w-5xl">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={publicImageUrl(logoUrl, { width: 224, height: 224, quality: 76, resize: "contain" })} alt={`Logo ${brandName}`} width="112" height="112" decoding="async" className="mx-auto mb-4 h-20 w-20 rounded-full object-contain shadow-[0_20px_48px_rgba(0,0,0,0.24)] sm:mb-8 sm:h-28 sm:w-28 sm:shadow-[0_24px_60px_rgba(0,0,0,0.24)]" />
          ) : null}
          <p className="text-[10px] font-bold uppercase leading-5 tracking-[0.24em] text-white/75 sm:text-xs sm:tracking-[0.34em]">{site.eyebrow || `${segment.name} e atendimento personalizado`}</p>
          <h1 className="mx-auto mt-3 max-w-5xl text-[2.55rem] font-semibold leading-[1.02] tracking-tight sm:mt-5 sm:text-7xl sm:leading-[1.03]">
            {site.titulo_hero || `Cuidado especializado em ${brandName}`}
          </h1>
          <p className="mx-auto mt-4 max-w-3xl text-base leading-7 text-white/82 sm:mt-6 sm:text-lg sm:leading-8">
            {site.subtitulo_hero || `${place("Conheça a clínica")}, veja os ${procedimentosLower} e reserve seu horário online com segurança.`}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3 sm:mt-8">
            <a href="#agendar" className="rounded-full border border-white bg-white px-7 py-4 text-sm font-bold text-[#17130f] shadow-[0_20px_48px_rgba(0,0,0,0.24)] transition hover:bg-[#f5eee8]">Agendar {procedimentoLower}</a>
            <a href="#servicos" className="rounded-full border border-white/40 bg-white/10 px-7 py-4 text-sm font-bold text-white backdrop-blur">Conheça os serviços</a>
          </div>
        </div>
        <div className="absolute bottom-5 left-1/2 hidden h-10 w-6 -translate-x-1/2 rounded-full border border-white/55 sm:block sm:bottom-8">
          <span className="mx-auto mt-2 block h-2 w-1 rounded-full bg-white/75" />
        </div>
      </section>

      {normalizeSectionOrder(meta.site_publico?.secoes_ordem).map((key) => <Fragment key={key}>{sections[key]}</Fragment>)}

      <footer className="bg-[#151515] px-5 py-16 text-white sm:px-8">
        <div className="mx-auto grid max-w-7xl gap-10 md:grid-cols-[1.2fr_0.8fr_1fr]">
          <div>
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={publicImageUrl(logoUrl, { width: 224, height: 224, quality: 76, resize: "contain" })} alt={`Logo ${brandName}`} width="112" height="112" loading="lazy" decoding="async" className="h-28 w-28 rounded-2xl object-contain bg-white/8 p-2" />
            ) : null}
            <h3 className="mt-5 text-xl font-semibold">{brandName}</h3>
            <p className="mt-3 max-w-sm text-sm leading-7 text-white/65">{professionalName}</p>
            <p className="mt-1 text-sm text-white/55">{site.eyebrow || `${segment.name} e atendimento personalizado`}</p>
          </div>
          <div>
            <h4 className="font-semibold">Links rápidos</h4>
            <div className="mt-5 grid gap-3 text-sm text-white/68">
              <a href="#topo">Início</a>
              <a href="#sobre">Sobre</a>
              <a href="#servicos">Serviços</a>
              {lojinhaAtiva ? <a href="#loja">Lojinha</a> : null}
              {showTestimonials ? <a href="#depoimentos">Depoimentos</a> : null}
              {site.faq_ativo !== false && faqItems.length ? <a href="#faq">Dúvidas frequentes</a> : null}
              <a href="#agendar">Agendamento</a>
              <a href="#localizacao">Localização</a>
              <a href="/termos">Termos de uso</a>
              <a href="/privacidade">Privacidade</a>
              <a href="/login-cliente">{place("Área da clínica")}</a>
            </div>
          </div>
          <div>
            <h4 className="font-semibold">Contato</h4>
            <div className="mt-5 space-y-4 text-sm leading-6 text-white/68">
              {address ? <p className="flex gap-3"><MapPin size={18} className="mt-0.5 shrink-0" /> {address}</p> : null}
              {clinic.telefone ? <p className="flex gap-3"><MessageCircle size={18} className="mt-0.5 shrink-0" /> {clinic.telefone}</p> : null}
              <div className="flex gap-3 pt-2">
                {site.instagram_url ? <a href={site.instagram_url} target="_blank" aria-label="Instagram" title="Instagram" className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/16"><InstagramMark size={18} /></a> : null}
                {whatsapp ? <a href={`https://wa.me/55${whatsapp}`} target="_blank" className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10"><MessageCircle size={18} /></a> : null}
              </div>
            </div>
          </div>
        </div>
        <div className="mx-auto mt-12 flex max-w-7xl flex-col items-center gap-5 border-t border-white/10 pt-8 text-center text-xs text-white/50">
          <p>© {year} {brandName}. Todos os direitos reservados.</p>
          <div className="flex items-center gap-2 text-white/60">
            <span>Feito pela</span>
            <Image src="/nexawi-clinicas.png" alt="NexaWi Clínicas" width={92} height={40} unoptimized className="h-auto w-[92px]" />
          </div>
        </div>
      </footer>

      {whatsapp ? (
        <a href={`https://wa.me/55${whatsapp}`} target="_blank" className="public-whatsapp-float whatsapp-pulse flex h-14 w-14 items-center justify-center rounded-full bg-[#20c55e] text-white shadow-[0_18px_44px_rgba(32,197,94,0.34)]">
          <MessageCircle size={27} />
        </a>
      ) : null}

      <PublicLeadForm slug={clinic.slug} query={query} previewMode={previewMode} />
      {previewMode ? null : <PublicAnalyticsTracker slug={clinic.slug} />}
      <PublicMobileMenu lojinhaAtiva={lojinhaAtiva} depoimentosAtivos={showTestimonials} equipeAtiva={teamVisible} />
    </main>
    </PlaceProvider>
  );
}
