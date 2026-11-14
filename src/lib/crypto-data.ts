/**
 * Données et filtres pour achat / vente crypto.
 */
import api from './axios';
import { CACHE_KEYS, getCache, setCache, withCache } from './cache';
import { fetchUserPhonesList } from './transaction-data';

export interface CryptoRecord {
  id: number | string;
  active_for_buy?: boolean;
  active_for_sale?: boolean;
  enable?: boolean;
  is_active?: boolean;
}

export interface CryptoNetworkRecord {
  id: number;
  is_active?: boolean;
  crypto?: { id: number };
}

export function filterBuyCryptos<T extends CryptoRecord>(cryptos: T[]): T[] {
  return cryptos.filter(
    (c) => c.enable !== false && c.active_for_buy !== false && c.is_active !== false
  );
}

export function filterSaleCryptos<T extends CryptoRecord>(cryptos: T[]): T[] {
  return cryptos.filter(
    (c) => c.enable !== false && c.active_for_sale !== false && c.is_active !== false
  );
}

export function filterCryptoNetworksForCrypto<T extends CryptoNetworkRecord>(
  networks: T[],
  cryptoId: number | string
): T[] {
  return networks.filter(
    (n) => n.is_active !== false && String(n.crypto?.id) === String(cryptoId)
  );
}

export async function fetchCryptos(
  type: 'buy' | 'sale',
  forceRefresh = false
): Promise<unknown[]> {
  const cacheKey = type === 'buy' ? CACHE_KEYS.CRYPTOS_BUY : CACHE_KEYS.CRYPTOS_SALE;
  return withCache(
    cacheKey,
    async () => {
      const res = await api.get('/blaffa/crypto', { params: { type_trans: type } });
      const data = res.data?.results ?? res.data;
      return Array.isArray(data) ? data : [];
    },
    forceRefresh
  );
}

export async function fetchPaymentNetworks(forceRefresh = false): Promise<unknown[]> {
  return withCache(
    CACHE_KEYS.PAYMENT_NETWORKS,
    async () => {
      const res = await api.get('/blaffa/network/');
      return Array.isArray(res.data) ? res.data : [];
    },
    forceRefresh
  );
}

export async function fetchCryptoNetworks(forceRefresh = false): Promise<unknown[]> {
  return withCache(
    CACHE_KEYS.CRYPTO_NETWORKS,
    async () => {
      const res = await api.get('/betpay/crypto-network/');
      const data = res.data?.results ?? res.data;
      return Array.isArray(data) ? data : [];
    },
    forceRefresh
  );
}

/** Cryptos, réseaux paiement/blockchain et numéros — au démarrage ou après connexion. */
export async function bootstrapCryptoEssentials(force = false): Promise<void> {
  const token = localStorage.getItem('accessToken');
  if (!token) return;

  await Promise.allSettled([
    fetchCryptos('buy', force),
    fetchCryptos('sale', force),
    fetchPaymentNetworks(force),
    fetchCryptoNetworks(force),
    fetchUserPhonesList(force),
  ]);
}

export function getCachedBuyCryptos<T extends CryptoRecord>(): T[] {
  return filterBuyCryptos(getCache<T[]>(CACHE_KEYS.CRYPTOS_BUY) || []);
}

export function getCachedSaleCryptos<T extends CryptoRecord>(): T[] {
  return filterSaleCryptos(getCache<T[]>(CACHE_KEYS.CRYPTOS_SALE) || []);
}
