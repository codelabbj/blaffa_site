"use client"

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import TransactionHistory from '@/components/TransactionHistory';
import api from '@/lib/axios';
import { formatWhatsAppLink } from '@/lib/link-utils';
import { getCache, CACHE_KEYS } from '@/lib/cache';
import NotificationBadge from '@/components/NotificationBadge';
import {
  MessageCircle,
  X,
  BitcoinIcon,
  Send,
  Headset,
  Bot,
  Bell,
  Ticket,
  Coins,
  ArrowDownLeft,
  ArrowUpRight,
} from 'lucide-react';
import { Card, IconTile, type TileTone } from '@/components/ui/kit';
import Advertisement_Hero from '../../components/Advertisement_Hero';
import AndroidDownloadButton from '../../components/AndroidDownloadButton';
import { SupportChatbot } from '@/components/SupportChatbot';

export default function Dashboard() {
  const [isContactMenuOpen, setIsContactMenuOpen] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [telegramUrl, setTelegramUrl] = useState('');
  const [whatsappUrl, setWhatsappUrl] = useState('');
  const [downloadApkLink, setDownloadApkLink] = useState('');
  const [chatbotEnabled, setChatbotEnabled] = useState(false);
  const [telegramEnabled, setTelegramEnabled] = useState(false);
  const [whatsappEnabled, setWhatsappEnabled] = useState(false);
  const [cryptoEnable, setCryptoEnable] = useState(true);
  const [depositEnable, setDepositEnable] = useState(true);
  const [withdrawEnable, setWithdrawEnable] = useState(true);
  const [couponEnable, setCouponEnable] = useState(true);

  useEffect(() => {
    const savedTheme = localStorage.getItem('theme') || 'light';
    document.documentElement.classList.toggle('dark', savedTheme === 'dark');
  }, []);

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const response = await api.get('/blaffa/v2/setting/');

        if (response.status === 200) {
          const settingsData = response.data;
          const settings = Array.isArray(settingsData) ? settingsData[0] : settingsData;

          if (settings?.telegram) {
            setTelegramUrl(settings.telegram);
          }

          const rawDownloadLink = settings?.dowload_apk_link || settings?.download_apk_link;
          if (rawDownloadLink) {
            setDownloadApkLink(rawDownloadLink);
          }

          if (settings?.whatsapp_phone) {
            setWhatsappUrl(formatWhatsAppLink(settings.whatsapp_phone_indi, settings.whatsapp_phone));
          }

          if (Object.prototype.hasOwnProperty.call(settings, 'use_chatbot')) {
            setChatbotEnabled(Boolean(settings.use_chatbot));
          }
          if (Object.prototype.hasOwnProperty.call(settings, 'use_telegram')) {
            setTelegramEnabled(Boolean(settings.use_telegram));
          }
          if (Object.prototype.hasOwnProperty.call(settings, 'use_whatsapp')) {
            setWhatsappEnabled(Boolean(settings.use_whatsapp));
          }
          if (Object.prototype.hasOwnProperty.call(settings, 'crypto_enable')) {
            setCryptoEnable(settings.crypto_enable);
          }
          if (Object.prototype.hasOwnProperty.call(settings, 'deposit_enable')) {
            setDepositEnable(settings.deposit_enable);
          }
          if (Object.prototype.hasOwnProperty.call(settings, 'withdraw_enable')) {
            setWithdrawEnable(settings.withdraw_enable);
          }
          if (Object.prototype.hasOwnProperty.call(settings, 'coupon_enable')) {
            setCouponEnable(settings.coupon_enable);
          }
        }
      } catch (error) {
        console.error('Error fetching settings:', error);
      }
    };

    fetchSettings();
  }, []);

  const profile = getCache<any>(CACHE_KEYS.USER_PROFILE);
  const firstName: string = (profile?.first_name || '').trim();
  const initials = ((profile?.first_name?.[0] || '') + (profile?.last_name?.[0] || '')).toUpperCase() || 'B';
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Bonjour' : hour < 18 ? 'Bon après-midi' : 'Bonsoir';

  const sheetItem = 'soft-press flex items-center gap-3 rounded-2xl border border-[var(--soft-line)] bg-[var(--soft-surface)] py-2.5 pl-4 pr-2.5 text-[15px] font-semibold text-[var(--ink)] shadow-[var(--soft-shadow-lift)] whitespace-nowrap';

  return (
    <div className="relative flex min-h-screen flex-col bg-[var(--soft-bg)] text-[var(--ink)]">
      <header className="sticky top-0 z-40 bg-[var(--soft-bg)]/90 backdrop-blur-md pt-[env(safe-area-inset-top)]">
        <div className="flex items-center gap-3 px-5 py-3">
          <Link href="/profile" className="soft-press flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#1f4e9c] text-[15px] font-semibold text-white shadow-[0_6px_16px_-6px_rgba(31,78,156,0.6)]">
            {initials}
          </Link>
          <div className="min-w-0 flex-1 animate-soft-rise">
            <p className="text-[13px] text-[var(--ink-3)]">{greeting} 👋</p>
            <p className="truncate text-[17px] font-semibold tracking-tight">{firstName || 'Bienvenue sur Blaffa'}</p>
          </div>
          <Link href="/contact" aria-label="Support" className="soft-press flex h-11 w-11 items-center justify-center rounded-full bg-[var(--soft-surface)] text-[var(--ink-2)] shadow-[var(--soft-shadow)]">
            <Headset className="h-5 w-5" strokeWidth={1.8} />
          </Link>
          <Link href="/notifications" aria-label="Notifications" className="soft-press relative flex h-11 w-11 items-center justify-center rounded-full bg-[var(--soft-surface)] text-[var(--ink-2)] shadow-[var(--soft-shadow)]">
            <Bell className="h-5 w-5 animate-soft-wiggle" strokeWidth={1.8} />
            <NotificationBadge />
          </Link>
        </div>
      </header>

      <main className="flex-grow pb-32">
        <div className="space-y-7 px-5 pt-1 stagger">
          <div className="flex justify-center md:justify-end">
            <AndroidDownloadButton downloadLink={downloadApkLink} />
          </div>

          <Advertisement_Hero />

          {(depositEnable || withdrawEnable || couponEnable) && (
            <Card className="flex justify-around px-2 py-4">
              {depositEnable && (
                <QuickAction href="/deposit" label="Dépôt" tone="ok" icon={<ArrowDownLeft className="h-6 w-6" strokeWidth={2.2} />} />
              )}
              {withdrawEnable && (
                <QuickAction href="/withdraw" label="Retrait" tone="bad" icon={<ArrowUpRight className="h-6 w-6" strokeWidth={2.2} />} />
              )}
              {couponEnable && (
                <QuickAction href="/coupon" label="Coupon" tone="warn" icon={<Ticket className="h-6 w-6" strokeWidth={1.9} />} />
              )}
            </Card>
          )}

          {cryptoEnable && (
            <div className="grid grid-cols-2 gap-3">
              <Link href="/crypto/buy" className="soft-press flex h-12 items-center justify-center gap-2 rounded-2xl bg-[#1f4e9c] text-[14px] font-semibold text-white shadow-[0_6px_16px_-6px_rgba(31,78,156,0.5)]">
                <BitcoinIcon className="h-[18px] w-[18px]" /> Achat crypto
              </Link>
              <Link href="/crypto/sell" className="soft-press flex h-12 items-center justify-center gap-2 rounded-2xl bg-[var(--info-tint)] text-[14px] font-semibold text-[var(--info)]">
                <Coins className="h-[18px] w-[18px]" /> Vente crypto
              </Link>
            </div>
          )}

          <section>
            <TransactionHistory />
          </section>
        </div>
      </main>

      {(chatbotEnabled || (telegramEnabled && telegramUrl) || (whatsappEnabled && whatsappUrl)) && (
        <div className="fixed bottom-24 right-5 z-40">
          {isContactMenuOpen && (
            <button
              type="button"
              aria-label="Fermer"
              className="fixed inset-0 -z-10 bg-black/20 animate-in fade-in duration-200"
              onClick={() => setIsContactMenuOpen(false)}
            />
          )}
          <button
            onClick={() => setIsContactMenuOpen(!isContactMenuOpen)}
            aria-label="Contacter le support"
            className={`soft-press flex h-14 w-14 items-center justify-center rounded-full bg-[#1f4e9c] text-white shadow-[0_10px_26px_-8px_rgba(31,78,156,0.6)] ${isContactMenuOpen ? '' : 'animate-soft-breathe'}`}
          >
            <span className={`transition-transform duration-300 ${isContactMenuOpen ? 'rotate-90' : 'rotate-0'}`}>
              {isContactMenuOpen ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" strokeWidth={2} />}
            </span>
          </button>

          {isContactMenuOpen && (
            <div className="absolute bottom-[70px] right-0 flex flex-col items-end gap-2.5 stagger">
              {chatbotEnabled && (
                <button
                  type="button"
                  onClick={() => {
                    setIsContactMenuOpen(false);
                    setIsChatOpen(true);
                  }}
                  className={sheetItem}
                >
                  Assistant IA
                  <IconTile tone="info" size={34}><Bot className="h-[18px] w-[18px]" /></IconTile>
                </button>
              )}
              {telegramEnabled && telegramUrl ? (
                <a href={telegramUrl} target="_blank" rel="noopener noreferrer" className={sheetItem}>
                  Telegram
                  <IconTile tone="info" size={34}><Send className="h-[18px] w-[18px]" /></IconTile>
                </a>
              ) : null}
              {whatsappEnabled && whatsappUrl ? (
                <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className={sheetItem}>
                  WhatsApp
                  <IconTile tone="ok" size={34}><Image src="/whatsapp.png" width={18} height={18} alt="" /></IconTile>
                </a>
              ) : null}
            </div>
          )}
        </div>
      )}

      {isChatOpen && chatbotEnabled && (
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
              <button
                type="button"
                onClick={() => setIsChatOpen(false)}
                className="soft-press flex h-10 w-10 items-center justify-center rounded-full bg-[var(--soft-muted)] text-[var(--ink-2)]"
                aria-label="Fermer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="min-h-0 flex-1 px-3 pb-2">
              <SupportChatbot hideHeader pageKey="dashboard" route="/dashboard" screenTitle="Dashboard" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function QuickAction({ href, label, icon, tone }: { href: string; label: string; icon: React.ReactNode; tone: TileTone }) {
  return (
    <Link href={href} className="soft-press group flex flex-1 flex-col items-center gap-2 rounded-2xl px-1 py-1">
      <IconTile tone={tone} size={58} className="rounded-[20px] transition-transform duration-300 group-hover:-translate-y-0.5 group-active:scale-90">
        {icon}
      </IconTile>
      <span className="text-center text-[13.5px] font-semibold leading-tight text-[var(--ink)]">{label}</span>
    </Link>
  );
}
