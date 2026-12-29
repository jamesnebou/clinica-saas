'use client'

import { useEffect } from 'react'
import { currentOrigin, withOrigin } from '@/lib/marketing/whatsapp-origin.mjs'

export default function WhatsAppOrigin() {
  useEffect(() => {
    currentOrigin()
    const mark = (event) => {
      const link = event.target?.closest?.('a[href*="wa.me/5577999358704"]')
      if (link) link.href = withOrigin(link.href, currentOrigin())
    }
    // auxclick cobre quem abre o link com o botão do meio.
    document.addEventListener('click', mark, true)
    document.addEventListener('auxclick', mark, true)
    return () => {
      document.removeEventListener('click', mark, true)
      document.removeEventListener('auxclick', mark, true)
    }
  }, [])
  return null
}
