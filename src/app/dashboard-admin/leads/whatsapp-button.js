"use client";

import { MessageCircle } from "lucide-react";
import { registerLeadContactAction } from "../growth-actions";
import { whatsappHref } from "@/lib/admin/growth-core.mjs";

// Abre a conversa com a mensagem pronta (o James ainda confere e envia) e anota o contato.
export function LeadWhatsAppButton({ id, phone, message, label, children, className = "" }) {
  const href = whatsappHref(phone, message);
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className} onClick={() => { registerLeadContactAction(id, label).catch(() => {}); }}>
      <MessageCircle size={16} aria-hidden="true" />{children}
    </a>
  );
}
