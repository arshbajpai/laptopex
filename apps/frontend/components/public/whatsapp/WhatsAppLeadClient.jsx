"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { getVisitorTrackingContext } from "@/utils/visitorTrackingClient";
import { getLocationUpdatedEventName } from "@/utils/locationClient";

export default function WhatsAppLeadClient() {
  const pathname = usePathname();
  useEffect(() => {
    if (pathname.startsWith('/admin') || pathname.startsWith('/api')) return;
    const update = () => {
      const context = getVisitorTrackingContext();
      document.querySelectorAll('a[href]').forEach(anchor => {
        const href = anchor.dataset.laptopexWhatsappTemplate || anchor.getAttribute('href') || '';
        let url; try { url = new URL(href, location.origin); } catch { return; }
        if (!['wa.me','api.whatsapp.com','web.whatsapp.com'].includes(url.hostname)) return;
        anchor.dataset.laptopexWhatsappTemplate = href;
        const touch = JSON.stringify([location.href, context.tracking || {}]);
        if (!anchor.dataset.chatbotRef || anchor.dataset.chatbotTouch !== touch) {
          const random = crypto.getRandomValues(new Uint32Array(2));
          anchor.dataset.chatbotRef = 'cb' + Date.now() + random[0] + random[1];
          anchor.dataset.chatbotTouch = touch;
        }
        const query = new URLSearchParams({ ref_id:anchor.dataset.chatbotRef, text:url.searchParams.get('text') || 'Hi LaptopEx',
          page_url:location.href, rfid:context.rfid || '', tracking:JSON.stringify(context.tracking || {}), location:JSON.stringify(context.location || {}) });
        const next = '/api/whatsapp-click?' + query;
        if (anchor.getAttribute('href') !== next) anchor.setAttribute('href',next);
      });
    };
    update();
    let timer;
    const observer = new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(update,100); });
    observer.observe(document.body,{childList:true,subtree:true});
    const click = event => {
      const anchor = event.target.closest?.('a[data-laptopex-whatsapp-template]');
      if (!anchor) return;
      update();
      const url = new URL(anchor.href, location.origin);
      url.searchParams.set('event_id', crypto.randomUUID());
      anchor.href = url.toString();
      window.dataLayer?.push({event:'whatsapp_chat'});
    };
    document.addEventListener('click',click,true);
    window.addEventListener(getLocationUpdatedEventName(),update);
    return () => { observer.disconnect();clearTimeout(timer);document.removeEventListener('click',click,true);window.removeEventListener(getLocationUpdatedEventName(),update); };
  },[pathname]);
  return null;
}
