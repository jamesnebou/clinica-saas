import { after } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import {
  consumePublicRateLimit,
  noStoreJson,
  publicRateLimitResponse,
  publicRequestFingerprint,
  trustedPublicRequestIp,
} from "@/lib/security/public-antiabuse";
import { readBoundedJson, safeMarketingMetadata, safeAnalyticsPath } from "@/lib/security/public-antiabuse-core.mjs";
import {
  allowsMarketing,
  cleanText,
  isValidMetaEventId,
  normalizeMarketingAttribution,
} from "@/lib/tracking/core.mjs";
import { buildMetaUserData, sendMetaConversionEvent } from "@/lib/tracking/meta-capi";

export const runtime = "nodejs";

const EVENTS = new Set([
  "landing_view",
  "cta_click",
  "demo_click",
  "demo_access",
  "pricing_click",
  "whatsapp_click",
  "lead_submit",
  "roi_calculate",
  "demo_module_view",
  "demo_cta_click",
  "hero_secondary_click",
  "signup_click",
  "signup_started",
  "signup_completed",
  "lead_form_start",
  "hero_primary_cta_click",
  "pricing_view",
  "faq_open",
  "video_play",
  "video_half",
  "video_complete",
  "product_gallery_tab",
  "plan_comparison_view",
  "plan_comparison_interaction",
  "plan_recommendation_click",
  "segment_landing_click",
]);

function sourceUrl(request, page) {
  try {
    return new URL(cleanText(page, 500) || "/", request.nextUrl.origin).toString();
  } catch {
    return request.nextUrl.origin;
  }
}

export async function POST(request) {
  try {
    const parsed = await readBoundedJson(request, 24_576);
    if (!parsed.ok) return noStoreJson({ ok: false }, { status: parsed.status });
    const body = parsed.value;
    if (!EVENTS.has(body.event_name)) return noStoreJson({ ok: false }, { status: 400 });

    const rateLimit = await consumePublicRateLimit({ scope: "marketing_events", headers: request.headers });
    if (!rateLimit.allowed) return publicRateLimitResponse(rateLimit);

    const ip = trustedPublicRequestIp(request.headers);
    const ipHash = publicRequestFingerprint(request.headers);
    const metadata = safeMarketingMetadata(body.metadata);
    const attribution = normalizeMarketingAttribution(body);
    const page = cleanText(body.page, 500) || attribution.last_touch?.landing_page || attribution.first_page || "/";
    const eventId = isValidMetaEventId(body.meta_event_id) ? body.meta_event_id : null;

    if (body.external_only !== true) {
      const { error } = await supabaseAdmin.from("clinica_marketing_eventos").insert({
        event_name: body.event_name,
        session_id: cleanText(body.session_id, 100),
        pagina: safeAnalyticsPath(page),
        referrer: safeAnalyticsPath(body.referrer),
        utm_source: attribution.utm_source || null,
        utm_medium: attribution.utm_medium || null,
        utm_campaign: attribution.utm_campaign || null,
        utm_content: attribution.utm_content || null,
        utm_term: attribution.utm_term || null,
        gclid: attribution.gclid || null,
        gbraid: attribution.gbraid || null,
        wbraid: attribution.wbraid || null,
        consent: attribution.consent,
        metadata: { ...metadata, ...(eventId ? { meta_event_id: eventId } : {}) },
        ip_hash: ipHash,
      });
      if (error) throw error;
    }

    // Somente a visualização de uma superfície de aquisição vira evento padrão Meta aqui.
    // Eventos internos como demo_click/pricing_click continuam apenas no analytics da NexaWi.
    if (body.event_name === "landing_view" && eventId && allowsMarketing(attribution)) {
      const viewInput = {
        eventName: "ViewContent",
        eventId,
        eventTime: new Date(),
        eventSourceUrl: sourceUrl(request, page),
        userData: buildMetaUserData({
          fbc: attribution.fbc,
          fbp: attribution.fbp,
          clientIpAddress: ip,
          clientUserAgent: request.headers.get("user-agent"),
        }),
        customData: {
          segment: metadata.segment || attribution.segment,
          page_type: metadata.page_type || attribution.page_type || "marketing",
          content_name: metadata.content_name || "NexaWi Clínicas",
          content_category: metadata.content_category || "SaaS B2B",
        },
      };
      after(async () => {
        const result = await sendMetaConversionEvent(viewInput);
        if (!result.ok && !result.skipped) {
          console.error("meta_capi_view_content_failed", { code: result.code || "unknown" });
        }
      });
    }

    return noStoreJson({ ok: true });
  } catch (error) {
    console.error("marketing_event_register_failed", { code: error?.code || "unknown" });
    return noStoreJson({ ok: false }, { status: 500 });
  }
}
