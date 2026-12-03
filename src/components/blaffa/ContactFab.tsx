'use client';

/* Bouton flottant de contact (Assistant IA, Telegram, WhatsApp) — repris de l'ancien tableau de bord. */
import React, { useState } from 'react';
import Image from 'next/image';
import { Bot, MessageCircle, Send, X } from 'lucide-react';
import { IconTile } from '@/components/ui/kit';
import { SupportChatbot } from '@/components/SupportChatbot';
import { formatWhatsAppLink } from '@/lib/link-utils';

export interface ContactSettings {
  telegram?: string; whatsapp_phone?: string; whatsapp_phone_indi?: string;
  use_chatbot?: boolean; use_telegram?: boolean; use_whatsapp?: boolean;
}

const sheetItem = 'soft-press flex items-center gap-3 rounded-2xl border border-[var(--soft-line)] bg-[var(--soft-surface)] py-2.5 pl-4 pr-2.5 text-[15px] font-semibold text-[var(--ink)] shadow-[var(--soft-shadow-lift)] whitespace-nowrap';

export default function ContactFab({ settings }: { settings: ContactSettings }) {
  const [open, setOpen] = useState(false);
  const [chat, setChat] = useState(false);
  const chatbotEnabled = Boolean(settings.use_chatbot);
  const telegramUrl = settings.use_telegram ? settings.telegram || '' : '';
  const whatsappUrl = settings.use_whatsapp && settings.whatsapp_phone
    ? formatWhatsAppLink(settings.whatsapp_phone_indi || '', settings.whatsapp_phone) : '';

  if (!chatbotEnabled && !telegramUrl && !whatsappUrl) return null;

  return (
    <>
      <div className="fixed bottom-24 right-5 z-40">
        {open && (
          <button type="button" aria-label="Fermer" className="fixed inset-0 -z-10 bg-black/20 animate-in fade-in duration-200" onClick={() => setOpen(false)} />
        )}
        <button
          onClick={() => setOpen(!open)}
          aria-label="Contacter le support"
          className={`soft-press flex h-14 w-14 items-center justify-center rounded-full bg-[#1f4e9c] text-white shadow-[0_10px_26px_-8px_rgba(31,78,156,0.6)] ${open ? '' : 'animate-soft-breathe'}`}
        >
          <span className={`transition-transform duration-300 ${open ? 'rotate-90' : 'rotate-0'}`}>
            {open ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" strokeWidth={2} />}
          </span>
        </button>

        {open && (
          <div className="absolute bottom-[70px] right-0 flex flex-col items-end gap-2.5 stagger">
            {chatbotEnabled && (
              <button type="button" onClick={() => { setOpen(false); setChat(true); }} className={sheetItem}>
                Assistant IA
                <IconTile tone="info" size={34}><Bot className="h-[18px] w-[18px]" /></IconTile>
              </button>
            )}
            {telegramUrl ? (
              <a href={telegramUrl} target="_blank" rel="noopener noreferrer" className={sheetItem}>
                Telegram
                <IconTile tone="info" size={34}><Send className="h-[18px] w-[18px]" /></IconTile>
              </a>
            ) : null}
            {whatsappUrl ? (
              <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className={sheetItem}>
                WhatsApp
                <IconTile tone="ok" size={34}><Image src="/whatsapp.png" width={18} height={18} alt="" /></IconTile>
              </a>
            ) : null}
          </div>
        )}
      </div>

      {chat && chatbotEnabled && (
        <div className="fixed inset-0 z-[60] flex flex-col justify-end bg-black/40 animate-in fade-in duration-200">
          <div className="mx-auto flex h-[min(78vh,640px)] max-h-[calc(100dvh-env(safe-area-inset-top)-4.5rem)] w-full max-w-lg flex-col rounded-t-[28px] bg-[var(--soft-surface)] pb-[calc(env(safe-area-inset-bottom)+0.5rem)] shadow-2xl animate-in slide-in-from-bottom-10 duration-300">
            <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-[var(--soft-line)]" />
            <div className="flex shrink-0 items-center gap-3 px-4 pb-2 pt-3">
              <IconTile tone="info" size={40}><Bot className="h-5 w-5" /></IconTile>
              <div className="flex-1">
                <p className="text-[16px] font-semibold text-[var(--ink)]">Assistant IA</p>
                <p className="flex items-center gap-1.5 text-[12.5px] text-[var(--ok)]">
                  <span className="h-1.5 w-1.5 rounded-full bg-current animate-pulse" /> En ligne
                </p>
              </div>
              <button type="button" onClick={() => setChat(false)} className="soft-press flex h-10 w-10 items-center justify-center rounded-full bg-[var(--soft-muted)] text-[var(--ink-2)]" aria-label="Fermer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="min-h-0 flex-1 px-3 pb-2">
              <SupportChatbot hideHeader pageKey="dashboard" route="/dashboard" screenTitle="Dashboard" />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
