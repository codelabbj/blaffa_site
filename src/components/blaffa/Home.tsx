'use client';

import React, { useCallback, useEffect, useState } from 'react';
import ContactFab, { type ContactSettings } from './ContactFab';
import Link from 'next/link';
import TransactionHistory from '@/components/TransactionHistory';
import AdvertisementHero from '@/components/Advertisement_Hero';
import ConnectionError from '@/components/ConnectionError';
import api from '@/lib/axios';
import { getCache, setCache, CACHE_KEYS } from '@/lib/cache';
import { countUnread, fetchNotificationsPage, getUnreadCountFromCache } from '@/lib/notifications';
import { BxScreen, IconCoupon, IconIn, IconOut } from '@/components/blaffa/ui';

interface Settings extends ContactSettings {
  dowload_apk_link?: string; download_apk_link?: string;
  crypto_enable?: boolean; deposit_enable?: boolean; withdraw_enable?: boolean; coupon_enable?: boolean;
}
type Profile = { first_name?: string; last_name?: string };

function Action({ href, title, text, icon }: { href: string; title: string; text: string; icon: React.ReactNode }) {
  return (
    <Link href={href} className="bx-act bx-press">
      <div className="cir">{icon}</div>
      <div className="t">{title}</div>
      <div className="d">{text}</div>
    </Link>
  );
}

export default function Home({ guest, download }: { guest?: boolean; download?: (link: string) => React.ReactNode }) {
  const [settings, setSettings] = useState<Settings>(() => getCache<Settings>(CACHE_KEYS.SETTINGS) || {});
  const [profile, setProfile] = useState<Profile | null>(null);
  const [unread, setUnread] = useState(0);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', (localStorage.getItem('theme') || 'light') === 'dark');
    setProfile(getCache<Profile>(CACHE_KEYS.USER_PROFILE));
    setUnread(getUnreadCountFromCache());
    if (localStorage.getItem('accessToken')) {
      fetchNotificationsPage(1).then(({ results }) => setUnread(countUnread(results))).catch(() => undefined);
    }
  }, []);

  const load = useCallback(async () => {
    setOffline(false);
    try {
      const { data } = await api.get('/blaffa/v2/setting/');
      const fresh = Array.isArray(data) ? data[0] : data;
      if (fresh) {
        setSettings(fresh);
        setCache(CACHE_KEYS.SETTINGS, fresh);
      }
    } catch (e) {
      if (!(e as { response?: unknown }).response && !getCache(CACHE_KEYS.SETTINGS)) setOffline(true);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const initials = ((profile?.first_name?.[0] || '') + (profile?.last_name?.[0] || '')).toUpperCase() || 'B';
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Bonjour' : hour < 18 ? 'Bon après-midi' : 'Bonsoir';
  const on = (v?: boolean) => v !== false;

  return (
    <>
    <BxScreen className="home">
      <div className="bx-home-hd">
        <Link href={guest ? '/login' : '/profile'} className="bx-av bx-press" aria-label="Mon profil">{initials}</Link>
        <div className="hi"><div className="s" suppressHydrationWarning>{greeting} 👋</div><div className="n">{guest ? 'Blaffa' : 'Bienvenue sur Blaffa'}</div></div>
        {guest ? (
          <>
            <Link href="/login" className="bx-pillbtn bx-press">Connexion</Link>
            <Link href="/register" className="bx-pillbtn on bx-press">Inscription</Link>
          </>
        ) : (
          <>
        <Link href="/contact" className="bx-ic bx-press" aria-label="Support">🎧</Link>
        <Link href="/notifications" className="bx-ic bx-press" aria-label="Notifications">🔔{unread > 0 && <span className="pt" />}</Link>
          </>
        )}
      </div>
      {download?.(settings.dowload_apk_link || settings.download_apk_link || '')}
      {offline ? <ConnectionError onRetry={load} /> : (
        <>
          <div className="bx-ads" style={{ padding: "0 18px 16px" }}><AdvertisementHero /></div>
          <div className="bx-acts">
            {on(settings.deposit_enable) && <Action href="/deposit" title="Dépôt" text="Recharger" icon={<IconIn />} />}
            {on(settings.withdraw_enable) && <Action href="/withdraw" title="Retrait" text="Encaisser" icon={<IconOut />} />}
            {on(settings.coupon_enable) && <Action href="/coupon" title="Coupon" text="Valider" icon={<IconCoupon />} />}
          </div>
          {on(settings.crypto_enable) && (
            <div className="bx-chips" style={{ padding: '6px 20px 0', gap: 11 }}>
              <Link href="/crypto/buy" className="bx-chip bx-press">₿ Achat crypto</Link>
              <Link href="/crypto/sell" className="bx-chip bx-press">₿ Vente crypto</Link>
            </div>
          )}
          {guest ? (
            <>
              <div className="bx-sec"><h3>Activités récentes</h3><Link href="/login">Voir tout</Link></div>
              <div className="bx-empty">Connectez-vous pour voir vos dépôts et retraits.</div>
            </>
          ) : <TransactionHistory />}
        </>
      )}
      <div className="bx-home-bottom" />
    </BxScreen>
    {!guest && <ContactFab settings={settings} />}
    </>
  );
}
