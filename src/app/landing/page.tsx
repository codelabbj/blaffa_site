"use client"

import { useState, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import StaticTransactionHistory from '@/components/StaticTransactionHistory';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../../components/ThemeProvider';
import { Card, IconTile } from '@/components/ui/kit';
import { ArrowDownLeft, ArrowUpRight, Coins, Ticket } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getCache, setCache, CACHE_KEYS } from '@/lib/cache';
import {
  MessageCircle,
  X,
  BitcoinIcon,
  Send,
  Headset,
} from 'lucide-react';

import Advertisement_Hero from '../../components/Advertisement_Hero';
import AndroidDownloadButton from '../../components/AndroidDownloadButton';

export default function LandingPage() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [isLoading, setIsLoading] = useState(() => !getCache(CACHE_KEYS.SETTINGS));
  const [isContactMenuOpen, setIsContactMenuOpen] = useState(false);
  const [telegramUrl, setTelegramUrl] = useState('');
  const [cryptoEnable, setCryptoEnable] = useState(true);
  const [depositEnable, setDepositEnable] = useState(true);
  const [withdrawEnable, setWithdrawEnable] = useState(true);
  const [couponEnable, setCouponEnable] = useState(true);
  const [downloadApkLink, setDownloadApkLink] = useState('');

  useEffect(() => {
    const savedTheme = localStorage.getItem('theme') || 'light';
    document.documentElement.classList.toggle('dark', savedTheme === 'dark');
  }, []);

  // Fetch settings to get telegram URL (without token) - with cache fallback
  useEffect(() => {
    const applySettings = (settings: any) => {
      if (settings?.telegram) {
        setTelegramUrl(settings.telegram);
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
      const rawDownloadLink = settings?.dowload_apk_link || settings?.download_apk_link;
      if (rawDownloadLink) {
        setDownloadApkLink(rawDownloadLink);
      }
    };

    // Try cache first
    const cachedSettings = getCache(CACHE_KEYS.SETTINGS);
    if (cachedSettings) {
      applySettings(cachedSettings);
      setIsLoading(false);
    }

    const fetchTelegramUrl = async () => {
      try {
        const response = await fetch('https://api.blaffa.net/blaffa/v2/setting/', {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
          },
        });

        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }

        const settingsData = await response.json();
        const settings = Array.isArray(settingsData) ? settingsData[0] : settingsData;
        applySettings(settings);
        setCache(CACHE_KEYS.SETTINGS, settings);
      } catch (error) {
        console.error('Error fetching telegram URL from settings:', error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchTelegramUrl();
  }, []);

  // Removed artificial loading delay

  return (
    <div className="relative flex min-h-screen flex-col bg-[var(--soft-bg)] text-[var(--ink)]">
      {isLoading && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[var(--soft-bg)]">
          <div className="flex flex-col items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-[20px] bg-white shadow-[var(--soft-shadow)] animate-soft-breathe">
              <Image src="/logo.jpg" alt="Blaffa" width={52} height={52} className="object-contain" />
            </div>
            <div className="h-1 w-24 overflow-hidden rounded-full bg-[var(--soft-muted)]">
              <div className="h-full w-1/2 rounded-full bg-[#1f4e9c] animate-[softSlide_1.1s_ease-in-out_infinite]" />
            </div>
          </div>
        </div>
      )}

      <header className="sticky top-0 z-40 bg-[var(--soft-bg)]/90 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="flex items-center justify-between px-5 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-xl bg-white shadow-[var(--soft-shadow)]">
              <Image src="/logo.jpg" alt="Blaffa" width={38} height={38} className="object-contain" priority />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/login" className="soft-press rounded-full px-4 py-2.5 text-[14px] font-semibold text-[var(--ink)]">
              Connexion
            </Link>
            <Link href="/register" className="soft-press rounded-full bg-[#1f4e9c] px-4 py-2.5 text-[14px] font-semibold text-white shadow-[0_6px_16px_-6px_rgba(31,78,156,0.6)]">
              Inscription
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-grow space-y-6 px-5 pb-32 pt-1 stagger">
        <div className="flex justify-center md:justify-end">
          <AndroidDownloadButton downloadLink={downloadApkLink} />
        </div>
        <Advertisement_Hero />

        <Card className="flex justify-around px-2 py-4">
          {[
            { href: '/deposit', label: 'Dépôt', tone: 'ok' as const, icon: <ArrowDownLeft className="h-6 w-6" strokeWidth={2.2} /> },
            { href: '/withdraw', label: 'Retrait', tone: 'bad' as const, icon: <ArrowUpRight className="h-6 w-6" strokeWidth={2.2} /> },
            { href: '/coupon', label: 'Coupon', tone: 'warn' as const, icon: <Ticket className="h-6 w-6" strokeWidth={1.9} /> },
          ].map((a) => (
            <Link key={a.href} href={a.href} className="soft-press group flex flex-1 flex-col items-center gap-2 rounded-2xl px-1 py-1">
              <IconTile tone={a.tone} size={58} className="rounded-[20px] transition-transform duration-300 group-active:scale-90">{a.icon}</IconTile>
              <span className="text-[13.5px] font-semibold text-[var(--ink)]">{a.label}</span>
            </Link>
          ))}
        </Card>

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
          <StaticTransactionHistory />
        </section>
      </main>
    </div>
  );
}



