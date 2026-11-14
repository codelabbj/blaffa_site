/**
 * Données et filtres pour dépôt / retrait (plateformes, réseaux, numéros, IDs).
 */
import api from './axios';
import { CACHE_KEYS, getCache, setCache, withCache } from './cache';
import { fetchAppNames } from './blaffa-api';

export interface TransactionPlatform {
  id: string;
  enable?: boolean;
  active_for_deposit?: boolean;
  active_for_with?: boolean;
  is_active?: boolean;
}

export interface UserPhoneRecord {
  id: string;
  phone: string;
  network: string | number;
}

export interface IdLinkRecord {
  id: string;
  user?: string;
  link: string;
  app_name: { id: string };
}

export function parseIdLinks(data: unknown): IdLinkRecord[] {
  if (Array.isArray(data)) return data as IdLinkRecord[];
  if (data && typeof data === 'object') {
    const obj = data as { results?: unknown; data?: unknown };
    if (Array.isArray(obj.results)) return obj.results as IdLinkRecord[];
    if (Array.isArray(obj.data)) return obj.data as IdLinkRecord[];
  }
  return [];
}

export function filterDepositPlatforms<T extends TransactionPlatform>(platforms: T[]): T[] {
  return platforms.filter(
    (p) => p.enable !== false && p.active_for_deposit !== false && p.is_active !== false
  );
}

export function filterWithdrawPlatforms<T extends TransactionPlatform>(platforms: T[]): T[] {
  return platforms.filter(
    (p) => p.enable !== false && p.active_for_with !== false && p.is_active !== false
  );
}

export function filterPhonesForNetwork<T extends UserPhoneRecord>(
  phones: T[],
  networkId: string | number | null | undefined
): T[] {
  if (networkId == null) return [];
  return phones.filter((p) => String(p.network) === String(networkId));
}

export function filterIdsForPlatform<T extends IdLinkRecord>(
  ids: T[],
  platformId: string | null | undefined
): T[] {
  if (!platformId) return [];
  return ids.filter((id) => String(id.app_name?.id) === String(platformId));
}

export async function fetchSavedIds(forceRefresh = false): Promise<IdLinkRecord[]> {
  return withCache(
    CACHE_KEYS.SAVED_IDS,
    async () => {
      const res = await api.get('/blaffa/id_link');
      return parseIdLinks(res.data);
    },
    forceRefresh
  );
}

export async function fetchUserPhonesList(forceRefresh = false): Promise<UserPhoneRecord[]> {
  return withCache(
    CACHE_KEYS.USER_PHONES,
    async () => {
      const res = await api.get('/blaffa/user-phone/');
      return Array.isArray(res.data) ? res.data : [];
    },
    forceRefresh
  );
}

export async function fetchNetworks(
  type: 'deposit' | 'withdrawal',
  forceRefresh = false
): Promise<unknown[]> {
  const cacheKey =
    type === 'deposit' ? CACHE_KEYS.DEPOSIT_NETWORKS : CACHE_KEYS.WITHDRAW_NETWORKS;
  return withCache(
    cacheKey,
    async () => {
      const res = await api.get('/blaffa/network-v2/', { params: { type } });
      return Array.isArray(res.data) ? res.data : [];
    },
    forceRefresh
  );
}

export function upsertUserPhoneInCache(phone: UserPhoneRecord): UserPhoneRecord[] {
  const current = getCache<UserPhoneRecord[]>(CACHE_KEYS.USER_PHONES) || [];
  const updated = [...current.filter((p) => p.id !== phone.id), phone];
  setCache(CACHE_KEYS.USER_PHONES, updated);
  return updated;
}

export function removeUserPhoneFromCache(phoneId: string): UserPhoneRecord[] {
  const current = getCache<UserPhoneRecord[]>(CACHE_KEYS.USER_PHONES) || [];
  const updated = current.filter((p) => p.id !== phoneId);
  setCache(CACHE_KEYS.USER_PHONES, updated);
  return updated;
}

export function appendSavedIdToCache(id: IdLinkRecord): IdLinkRecord[] {
  const current = getCache<IdLinkRecord[]>(CACHE_KEYS.SAVED_IDS) || [];
  const updated = [...current, id];
  setCache(CACHE_KEYS.SAVED_IDS, updated);
  return updated;
}

export function removeSavedIdFromCache(id: string): IdLinkRecord[] {
  const current = getCache<IdLinkRecord[]>(CACHE_KEYS.SAVED_IDS) || [];
  const updated = current.filter((item) => item.id !== id);
  setCache(CACHE_KEYS.SAVED_IDS, updated);
  return updated;
}

/** Réseaux, numéros, IDs et plateformes — prioritaire après connexion / au démarrage. */
export async function bootstrapTransactionEssentials(force = false): Promise<void> {
  const token = localStorage.getItem('accessToken');
  if (!token) return;

  await Promise.allSettled([
    fetchNetworks('deposit', force),
    fetchNetworks('withdrawal', force),
    fetchUserPhonesList(force),
    fetchSavedIds(force),
    fetchAppNames('deposit', force),
    fetchAppNames('withdrawal', force),
  ]);
}
