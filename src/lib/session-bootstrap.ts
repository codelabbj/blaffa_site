/**
 * Préchargement silencieux après connexion ou au démarrage.
 * Aucun écran de chargement — les données arrivent en arrière-plan.
 */
import api from './axios';
import { setCache, CACHE_KEYS, isCacheFresh } from './cache';
import { fetchSettings, fetchAppNames } from './blaffa-api';
import { fetchNotificationsPage } from './notifications';
import { bootstrapTransactionEssentials } from './transaction-data';
import { bootstrapCryptoEssentials } from './crypto-data';

/** Données liées à l'utilisateur connecté (priorité haute, après login). */
export async function bootstrapUserSession(): Promise<void> {
  const token = localStorage.getItem('accessToken');
  if (!token) return;

  await Promise.allSettled([
    api.get('/auth/me').then((res) => {
      setCache(CACHE_KEYS.USER_PROFILE, res.data);
    }),
    fetchNotificationsPage(1),
    api.get('/blaffa/historic').then((res) => {
      setCache(CACHE_KEYS.RECENT_TRANSACTIONS, res.data?.results || res.data);
    }),
  ]);
}

/** Données des écrans (pub, coupons…) — en arrière-plan, sans bloquer l'UI. */
export async function bootstrapAppDataSilently(): Promise<void> {
  const token = localStorage.getItem('accessToken');
  if (!token) return;

  const tasks: Promise<unknown>[] = [];

  if (!isCacheFresh(CACHE_KEYS.SETTINGS)) {
    tasks.push(fetchSettings().catch(() => undefined));
  }
  if (!isCacheFresh(CACHE_KEYS.COUPON_PLATFORMS)) {
    tasks.push(fetchAppNames('coupon').catch(() => undefined));
  }
  if (!isCacheFresh(CACHE_KEYS.ADVERTISEMENTS)) {
    tasks.push(
      api.get('/blaffa/advertisement').then((res) => {
        const ads = Array.isArray(res.data) ? res.data : res.data?.results || [];
        setCache(CACHE_KEYS.ADVERTISEMENTS, ads);
      })
    );
  }
  if (!isCacheFresh(CACHE_KEYS.COUPONS)) {
    tasks.push(
      api.get('/blaffa/coupon').then((res) => {
        const data = res.data?.results || res.data || [];
        setCache(CACHE_KEYS.COUPONS, Array.isArray(data) ? data : []);
      })
    );
  }

  await Promise.allSettled(tasks);
}

/** Profil + données transaction (réseaux, numéros, IDs) — après login. */
export async function bootstrapAfterLogin(): Promise<void> {
  await Promise.allSettled([
    bootstrapUserSession(),
    bootstrapTransactionEssentials(true),
    bootstrapCryptoEssentials(true),
  ]);
}

/** Lance tout le bootstrap en silence au démarrage de l'app. */
export function startSilentBootstrap(): void {
  const token = localStorage.getItem('accessToken');
  if (!token) return;

  Promise.allSettled([
    bootstrapUserSession(),
    bootstrapTransactionEssentials(),
    bootstrapCryptoEssentials(),
    bootstrapAppDataSilently(),
  ]).catch(() => undefined);
}

export { bootstrapTransactionEssentials };
