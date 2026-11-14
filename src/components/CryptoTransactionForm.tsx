import React, { useState, useEffect } from 'react';
import { useTheme } from './ThemeProvider';
import { Phone, Copy, ArrowLeft, Info, Plus, CheckCircle, Trash2, ChevronLeft } from 'lucide-react';
import api from '@/lib/axios';
import { useTranslation } from 'react-i18next';

import { getCache, CACHE_KEYS } from '@/lib/cache';
import {
  filterPhonesForNetwork,
  upsertUserPhoneInCache,
  removeUserPhoneFromCache,
} from '@/lib/transaction-data';
import { formatPhoneForApi, formatPhoneForDisplay } from '@/lib/phone-format';

const BUY_ENDPOINT = '/blaffa/buy-crypto/v2';
const SALE_ENDPOINT = '/blaffa/sale-crypto/v2';

interface CryptoNetwork {
  id: number;
  name: string;
  symbol: string;
  logo: string;
  is_active: boolean;
  address?: string;
  crypto: {
    id: number;
    name: string;
  };
}

interface Network {
  id: string;
  name: string;
  public_name: string;
  country_code?: string;
  indication?: string;
  image?: string;
}

interface UserPhone {
  id: string;
  phone: string;
  network: number;
  network_name?: string;
}

interface Cryptocurrency {
  id: string | number;
  name: string;
  symbol: string;
  public_amount: number;
  logo?: string;
  sale_adress?: string;
  buy_price?: number | string;
  sale_price?: number | string;
}

interface CryptoTransactionFormProps {
  isVerified: boolean;
  crypto: Cryptocurrency;
  typeTrans: 'buy' | 'sale';
  selectedCryptoNetwork: CryptoNetwork;
  paymentNetworks: Network[];
  onBack: () => void;
}

export default function CryptoTransactionForm({ 
  isVerified, 
  crypto, 
  typeTrans, 
  selectedCryptoNetwork, 
  paymentNetworks,
  onBack
}: CryptoTransactionFormProps) {
  const { t } = useTranslation();
  const { theme } = useTheme();

  const [amount, setAmount] = useState('');
  const [quantity, setQuantity] = useState('');
  const [walletLink, setWalletLink] = useState('');
  const [confirmWalletLink, setConfirmWalletLink] = useState('');
  const transactionType = typeTrans;
  const [loading, setLoading] = useState(false);
  const [apiResult, setApiResult] = useState<Record<string, string> | null>(null);
  const [error, setError] = useState('');
  const [hash, setHash] = useState('');
  const [view, setView] = useState<'form' | 'sale_confirm' | 'buy_confirm'>('form');
  const [selectedPaymentNetwork, setSelectedPaymentNetwork] = useState<Network | null>(null);
  const [qrCodeData, setQrCodeData] = useState<{ qr_code_base64: string; address: string } | null>(null);
  const [qrLoading, setQrLoading] = useState(false);

  // Steps: details (wallet for buy only) -> payment_network -> phone -> amounts
  const [internalStep, setInternalStep] = useState<'details' | 'payment_network' | 'phone' | 'amounts'>(
    typeTrans === 'sale' ? 'payment_network' : 'details'
  );

  // Phone management
  const [userPhones, setUserPhones] = useState<UserPhone[]>(() => getCache<UserPhone[]>(CACHE_KEYS.USER_PHONES) || []);
  const [selectedPhone, setSelectedPhone] = useState<UserPhone | null>(null);
  const [phoneLoading, setPhoneLoading] = useState(() => !getCache(CACHE_KEYS.USER_PHONES));
  const [newPhoneNumber, setNewPhoneNumber] = useState('');
  const [showAddPhone, setShowAddPhone] = useState(false);

  // Helper to parse API errors
  const parseError = (err: any) => {
    const data = err.response?.data;
    if (!data) return t('Une erreur est survenue. Veuillez réessayer.');
    const code = data.code;
    if (code) {
      switch (code) {
        case 'token_not_valid': return t('Votre session est expirée ou invalide. Veuillez vous reconnecter.');
        case 'user_not_found': return t('Utilisateur non trouvé.');
      }
    }
    if (typeof data.detail === 'string') return data.detail;
    if (typeof data.message === 'string') return data.message;
    if (typeof data === 'object') {
      const firstError = Object.values(data)[0];
      if (Array.isArray(firstError) && firstError.length > 0) return firstError[0] as string;
      if (typeof firstError === 'string') return firstError;
    }
    return t('Une erreur est survenue. Veuillez réessayer.');
  };

  // Helper to get country flag based on indication
  const getCountryFlag = (indication?: string) => {
    if (!indication) return '🇧🇫';
    const c = indication.replace('+', '');
    switch (c) {
      case '226': return '🇧🇫'; case '225': return '🇨🇮'; case '223': return '🇲🇱';
      case '221': return '🇸🇳'; case '228': return '🇹🇬'; case '229': return '🇧🇯';
      case '237': return '🇨🇲'; case '224': return '🇬🇳'; case '241': return '🇬🇦';
      case '242': return '🇨🇬'; case '243': return '🇨🇩'; case '227': return '🇳🇪';
      case '233': return '🇬🇭'; case '234': return '🇳🇬'; default: return '🌍';
    }
  };

  // Helper to get effective price
  const getPrice = () => {
    const p = transactionType === 'buy' ? crypto.buy_price : crypto.sale_price;
    return Number(p || crypto.public_amount || 0);
  };

  // Calculate equivalent when quantity changes (Crypto -> Fiat)
  const handleQuantityChange = (q: string) => {
    setQuantity(q);
    const price = getPrice();
    if (!q || isNaN(Number(q)) || price <= 0) { setAmount(''); return; }
    setAmount((Number(q) * price).toFixed(0));
  };

  const handleAmountChange = (a: string) => {
    setAmount(a);
    const price = getPrice();
    if (!a || isNaN(Number(a)) || price <= 0) { setQuantity(''); return; }
    setQuantity((Number(a) / price).toFixed(6));
  };


  const loadPhonesForNetwork = (networkId: string) => {
    const allPhones = getCache<UserPhone[]>(CACHE_KEYS.USER_PHONES) || [];
    setUserPhones(filterPhonesForNetwork(allPhones, networkId));
    setPhoneLoading(false);
  };

  const handleAddPhone = async () => {
    if (!selectedPaymentNetwork || !newPhoneNumber.trim()) return;
    setError('');
    try {
      const formattedPhone = formatPhoneForApi(newPhoneNumber, selectedPaymentNetwork.indication);
      const res = await api.post('/blaffa/user-phone/', { phone: formattedPhone, network: selectedPaymentNetwork.id });
      if (res.status === 201) {
        upsertUserPhoneInCache(res.data);
        loadPhonesForNetwork(selectedPaymentNetwork.id);
        setNewPhoneNumber('');
        setShowAddPhone(false);
      }
    } catch (err: any) { setError(parseError(err)); }
  };

  const handleDeletePhone = async (phoneId: string) => {
    try {
      await api.delete(`/blaffa/user-phone/${phoneId}/`);
      removeUserPhoneFromCache(phoneId);
      if (selectedPaymentNetwork) loadPhonesForNetwork(selectedPaymentNetwork.id);
      if (selectedPhone?.id === phoneId) setSelectedPhone(null);
    } catch { /* ignore */ }
  };

  const formatPhone = (phone: string) =>
    formatPhoneForDisplay(phone, selectedPaymentNetwork?.indication);

  // Copy to clipboard
  const handleCopy = (text: string) => { navigator.clipboard.writeText(text); };

  // Handle continuing through steps
  const handleContinue = async () => {
    setError('');

    if (internalStep === 'details') {
      if (transactionType === 'buy') {
        if (!walletLink || !confirmWalletLink || walletLink !== confirmWalletLink) {
          setError(t('Les adresses de portefeuille ne correspondent pas.'));
          return;
        }
      }
      setInternalStep('payment_network');
      return;
    }

    if (internalStep === 'payment_network') {
      if (!selectedPaymentNetwork) {
        setError(t('Veuillez sélectionner un réseau de paiement.'));
        return;
      }
      loadPhonesForNetwork(selectedPaymentNetwork.id);
      setInternalStep('phone');
      return;
    }

    if (internalStep === 'phone') {
      if (!selectedPhone) {
        setError(t('Veuillez sélectionner un numéro de téléphone.'));
        return;
      }
      setInternalStep('amounts');
      return;
    }

    if (internalStep === 'amounts') {
      if (!quantity || !amount || Number(amount) <= 0) {
        setError(t('Veuillez entrer une quantité et un montant valides.'));
        return;
      }
      if (transactionType === 'sale') {
        setView('sale_confirm');
        return;
      }
      if (transactionType === 'buy') {
        setView('buy_confirm');
        return;
      }
    }
  };

  const submitBuy = async () => {
    if (!selectedPaymentNetwork || !selectedPhone) return;
    setLoading(true);
    try {
      const payload = {
        type_trans: 'buy',
        total_crypto: quantity,
        crypto_id: String(crypto.id),
        crypto_network_id: String(selectedCryptoNetwork.id),
        phone_number: selectedPhone.phone.replace(/\s+/g, '').replace(/^\+/, ''),
        network_id: selectedPaymentNetwork.id,
        amount: amount,
        wallet_link: walletLink,
      };
      const response = await api.post(BUY_ENDPOINT, payload);
      const data = response.data;
      setApiResult(data as Record<string, string>);
      // Only open tab if transaction_link exists
      if (data?.transaction_link) {
        window.open(data.transaction_link, '_blank');
      }
      setTimeout(() => {
        if (typeof window !== 'undefined') window.location.href = '/dashboard';
      }, 2000);
    } catch (err: any) {
      setError(parseError(err));
    } finally {
      setLoading(false);
    }
  };

  // Handle hash submission for sale
  const fetchQRCode = async (networkId: number | string) => {
    setQrLoading(true);
    try {
      const response = await api.get(`/betpay/crypto-network-qrcode`, {
        params: { network_id: String(networkId) }
      });
      setQrCodeData(response.data);
    } catch (err) {
      console.error('Error fetching QR code:', err);
    } finally {
      setQrLoading(false);
    }
  };

  useEffect(() => {
    if (view === 'sale_confirm' && selectedCryptoNetwork?.id) {
      fetchQRCode(selectedCryptoNetwork.id);
    }
  }, [view, selectedCryptoNetwork?.id]);

  const handleHashSubmit = async () => {
    if (!selectedPaymentNetwork || !selectedPhone) return;
    setLoading(true);
    setError('');
    try {
      const payload = {
        type_trans: 'sale',
        total_crypto: quantity,
        crypto_id: String(crypto.id),
        crypto_network_id: String(selectedCryptoNetwork.id),
        phone_number: selectedPhone.phone.replace(/\s+/g, '').replace(/^\+/, ''),
        network_id: selectedPaymentNetwork.id,
        amount: amount,
        hash,
      };
      const response = await api.post(SALE_ENDPOINT, payload);
      const data = response.data;
      setApiResult(data as Record<string, string>);
      // Only open tab if transaction_link exists
      if (data?.transaction_link) {
        window.open(data.transaction_link, '_blank');
      }
      setTimeout(() => {
        if (typeof window !== 'undefined') window.location.href = '/dashboard';
      }, 2000);
    } catch (err: any) {
      setError(parseError(err));
    } finally {
      setLoading(false);
    }
  };

  if (!isVerified) {
    return (
      <div className="p-4 bg-yellow-100 text-yellow-800 rounded-lg text-center">
        {t('Please verify your account to buy or sell crypto.')}
      </div>
    );
  }

  // ─────────────────────────────────────────────────────
  // SALE CONFIRMATION VIEW
  // ─────────────────────────────────────────────────────
  if (view === 'sale_confirm') {
    return (
      <div className="w-full min-h-[400px] flex flex-col">
        <div className="mb-6 flex items-center gap-3">
          <button type="button" onClick={() => setView('form')} aria-label="Retour" className="soft-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--soft-surface)] text-[var(--ink)] shadow-[var(--soft-shadow)]"><ChevronLeft className="h-5 w-5" /></button>
          <h1 className="text-[19px] font-semibold tracking-tight text-[var(--ink)]">Confirmation de l&apos;envoi</h1>
        </div>

        <p className={`text-sm mb-8 text-[var(--ink-2)]`}>
          Veuillez envoyer vos cryptos à l&apos;adresse ci-dessous dans votre portefeuille ({selectedCryptoNetwork.name}).
        </p>

        {qrLoading ? (
          <div className="flex flex-col items-center justify-center p-8 bg-gray-50 dark:bg-slate-800/30 rounded-2xl mb-6">
            <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mb-2"></div>
            <p className="text-xs text-gray-500">Chargement du QR Code...</p>
          </div>
        ) : qrCodeData ? (
          <div className="flex flex-col items-center gap-4 mb-6 p-6 bg-white dark:bg-slate-800 rounded-3xl shadow-sm border border-gray-100 dark:border-slate-700">
            <div className="bg-white p-3 rounded-2xl shadow-inner">
              <img 
                src={qrCodeData.qr_code_base64} 
                alt="QR Code" 
                className="w-48 h-48 object-contain"
              />
            </div>
            <div className="w-full">
              <p className={`text-xs font-bold mb-2 text-[var(--info)]`}>Adresse {selectedCryptoNetwork.name} :</p>
              <div className={`flex items-center gap-3 p-3 rounded-2xl border bg-[var(--soft-muted)] border-[var(--soft-line)]`}>
                <span className={`flex-1 font-mono text-xs break-all text-[var(--ink)]`}>
                  {qrCodeData.address}
                </span>
                <button
                  onClick={() => handleCopy(qrCodeData.address)}
                  className={`p-2 rounded-lg bg-[var(--info-tint)] text-[var(--info)]`}
                >
                  <Copy size={16} />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="mb-6">
            <p className={`text-sm font-bold mb-2 text-[var(--info)]`}>Adresse de destination :</p>
            <div className={`flex items-center gap-3 p-4 rounded-2xl border bg-[var(--soft-muted)] border-[var(--soft-line)]`}>
              <span className={`flex-1 font-mono text-sm break-all text-[var(--ink)]`}>
                {selectedCryptoNetwork.address || 'Adresse non disponible'}
              </span>
              <button
                onClick={() => handleCopy(selectedCryptoNetwork.address || '')}
                className={`p-2 rounded-lg bg-[var(--info-tint)] text-[var(--info)]`}
              >
                <Copy size={18} />
              </button>
            </div>
          </div>
        )}

        {/* Instruction Message */}
        <div className={`p-4 rounded-xl flex items-start gap-3 mb-6 bg-[var(--info-tint)] border border-transparent`}>
          <Info size={16} className="text-blue-500 shrink-0 mt-0.5" />
          <p className={`text-xs font-medium leading-relaxed text-[var(--info)]`}>
            Nous devons recevoir exactement <span className="font-bold underline">{quantity} {crypto.symbol || 'USDT'}</span> pour que vous puissiez recevoir <span className="font-bold underline">{amount} XOF</span>
          </p>
        </div>

        {/* Hash Input */}
        <div className={`p-3 rounded-xl flex items-start gap-2.5 mb-4 bg-[var(--warn-tint)] border border-transparent`}>
          <Info size={14} className="text-amber-500 shrink-0 mt-0.5" />
          <p className={`text-xs font-medium leading-relaxed text-[var(--warn)]`}>
            Veuillez copier le hash de la transaction et coller dans l&apos;espace ci-dessous.
          </p>
        </div>
        <div className="relative mt-2 mb-auto">
          <div className="absolute -top-3 left-4 px-2 bg-white dark:bg-slate-900 z-10">
            <span className="text-xs text-green-600 font-medium">Entrez le hash/id de la transaction</span>
          </div>
          <div className={`p-4 rounded-2xl border-2 border-green-500 bg-[var(--soft-surface)]`}>
            <input
              type="text"
              value={hash}
              onChange={(e) => setHash(e.target.value)}
              placeholder="0x..."
              className={`w-full bg-transparent outline-none text-lg text-[var(--ink)] placeholder:text-gray-400`}
            />
          </div>
        </div>

        <div className="mt-10">
          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-600 rounded-xl text-sm font-medium">
              {error}
            </div>
          )}
          <button
            onClick={handleHashSubmit}
            className="soft-press h-[52px] w-full rounded-2xl bg-[#1f4e9c] text-[15px] font-semibold text-white shadow-[0_8px_20px_-8px_rgba(31,78,156,0.55)] hover:bg-[#173f80] disabled:opacity-50"
            disabled={loading || !hash}
          >
            {loading ? t('Traitement...') : 'Valider'}
          </button>
        </div>
      </div>
    );
  }

  // ─────────────────────────────────────────────────────
  // BUY CONFIRMATION VIEW
  // ─────────────────────────────────────────────────────
  if (view === 'buy_confirm') {
    return (
      <div className="w-full min-h-[400px] flex flex-col">
        <div className="mb-6 flex items-center gap-3">
          <button type="button" onClick={() => setView('form')} aria-label="Retour" className="soft-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--soft-surface)] text-[var(--ink)] shadow-[var(--soft-shadow)]"><ChevronLeft className="h-5 w-5" /></button>
          <h1 className="text-[19px] font-semibold tracking-tight text-[var(--ink)]">Confirmation de l&apos;achat</h1>
        </div>

        <div className={`p-6 rounded-3xl mb-6 bg-[var(--soft-muted)] border border-[var(--soft-line)]`}>
          <div className="space-y-4">
            <div className="flex justify-between items-center pb-3 border-b border-gray-200 dark:border-slate-700">
              <span className="text-sm text-gray-500">Vous payez</span>
              <span className={`text-lg font-bold text-[var(--ink)]`}>{amount} XOF</span>
            </div>
            <div className="flex justify-between items-center pb-3 border-b border-gray-200 dark:border-slate-700">
              <span className="text-sm text-gray-500">Vous recevez</span>
              <span className={`text-lg font-bold text-blue-600`}>{quantity} {crypto.symbol}</span>
            </div>
            <div className="flex justify-between items-center pb-3 border-b border-gray-200 dark:border-slate-700">
              <span className="text-sm text-gray-500">Réseau Crypto</span>
              <span className={`text-sm font-medium text-[var(--ink)]`}>{selectedCryptoNetwork.name}</span>
            </div>
            <div className="flex justify-between items-center pb-3 border-b border-gray-200 dark:border-slate-700">
              <span className="text-sm text-gray-500">Mode de paiement</span>
              <span className={`text-sm font-medium text-[var(--ink)]`}>{selectedPaymentNetwork?.public_name}</span>
            </div>
            <div className="flex justify-between items-center pb-3 border-b border-gray-200 dark:border-slate-700">
              <span className="text-sm text-gray-500">Numéro</span>
              <span className={`text-sm font-medium text-[var(--ink)]`}>{selectedPhone?.phone}</span>
            </div>
            <div className="flex flex-col gap-2 pt-1">
              <span className="text-sm text-gray-500">Adresse de réception</span>
              <span className={`text-xs font-mono break-all p-3 rounded-lg bg-[var(--info-tint)] text-[var(--info)] border border-blue-100 dark:border-blue-900/30`}>
                {walletLink}
              </span>
            </div>
          </div>
        </div>

        <div className={`p-4 rounded-xl flex items-start gap-3 mb-8 bg-[var(--warn-tint)] border border-transparent`}>
          <Info size={16} className="text-orange-500 shrink-0 mt-0.5" />
          <p className={`text-xs font-medium leading-relaxed text-[var(--warn)]`}>
            Assurez-vous que l&apos;adresse de réception est correcte. Les transactions sur le réseau {selectedCryptoNetwork.name} sont définitives.
          </p>
        </div>

        <div className="mt-auto">
          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-600 rounded-xl text-sm font-medium">
              {error}
            </div>
          )}
          <button
            onClick={submitBuy}
            className="soft-press h-[52px] w-full rounded-2xl bg-[#1f4e9c] text-[15px] font-semibold text-white shadow-[0_8px_20px_-8px_rgba(31,78,156,0.55)] hover:bg-[#173f80] disabled:opacity-50"
            disabled={loading}
          >
            {loading ? t('Traitement...') : 'Confirmer l\'achat'}
          </button>
        </div>
      </div>
    );
  }

  // ─────────────────────────────────────────────────────
  // MAIN FORM STEPS
  // ─────────────────────────────────────────────────────
  const stepBack = () => {
    if (internalStep === 'details') onBack();
    else if (internalStep === 'payment_network') {
      if (transactionType === 'sale') onBack();
      else setInternalStep('details');
    }
    else if (internalStep === 'phone') setInternalStep('payment_network');
    else if (internalStep === 'amounts') setInternalStep('phone');
  };

  return (
    <div className="w-full">
      <button
        onClick={stepBack}
        className={`group flex items-center gap-2 mb-6 text-[var(--ink-2)] hover:text-[var(--ink)] transition-colors`}
      >
        <ArrowLeft />
        <span className="font-medium">Retour</span>
      </button>

      {/* ── STEP: Wallet details (buy only) ── */}
      {internalStep === 'details' && (
        <>
          <div className="mb-6">
            <h2 className={`text-xl font-bold text-[var(--ink)]`}>3. Informations du portefeuille</h2>
          </div>
          {transactionType === 'buy' ? (
            <div className="space-y-4 mb-6">
              <div className={`p-4 rounded-2xl border bg-[var(--soft-surface)] border-[#1f4e9c]`}>
                <label className={`block mb-2 text-sm text-[var(--ink)]`}>Adresse du portefeuille ({selectedCryptoNetwork.name})</label>
                <input
                  type="text"
                  value={walletLink}
                  onChange={(e) => setWalletLink(e.target.value)}
                  placeholder="Entrez l'adresse du portefeuille"
                  className={`w-full bg-transparent outline-none text-lg text-[var(--ink)] placeholder:text-gray-400`}
                />
              </div>
              <div className={`p-4 rounded-2xl border bg-[var(--soft-surface)] border-[var(--soft-line)]`}>
                <input
                  type="text"
                  value={confirmWalletLink}
                  onChange={(e) => setConfirmWalletLink(e.target.value)}
                  placeholder="Confirmer l'adresse du portefeuille"
                  className={`w-full bg-transparent outline-none text-lg text-[var(--ink)] placeholder:text-gray-400`}
                />
              </div>
              <div className="p-3 bg-orange-50 border border-orange-200 rounded-xl flex items-start gap-3">
                <div className="w-5 h-5 rounded-full border border-orange-400 text-orange-400 flex items-center justify-center text-xs flex-shrink-0 mt-0.5">i</div>
                <p className="text-sm text-orange-800 leading-snug">Vérifiez bien votre adresse. Les transactions crypto sont irréversibles.</p>
              </div>
            </div>
          ) : (
            <p className={`text-sm mb-6 text-[var(--ink-2)]`}>
              Vous allez vendre <strong>{crypto.name} ({crypto.symbol})</strong> sur le réseau <strong>{selectedCryptoNetwork.name}</strong>.
              Continuez pour indiquer le réseau de paiement.
            </p>
          )}
        </>
      )}

      {/* ── STEP: Payment network selection ── */}
      {internalStep === 'payment_network' && (
        <div className="space-y-4 mb-6">
          <h3 className={`text-lg font-bold mb-4 text-[var(--ink)]`}>4. Sélectionnez votre réseau de paiement</h3>
          <div className="space-y-3">
            {paymentNetworks.map((net) => (
              <div
                key={net.id}
                onClick={() => {
                  setSelectedPaymentNetwork(net);
                  loadPhonesForNetwork(net.id);
                  setInternalStep('phone');
                }}
                className={`flex items-center gap-4 p-4 rounded-2xl border cursor-pointer transition-all 
                  ${selectedPaymentNetwork?.id === net.id
                    ? 'border-[#1f4e9c] bg-[var(--info-tint)]'
                    : 'border-[var(--soft-line)] hover:bg-[var(--soft-muted)]'} 
                  bg-[var(--soft-surface)]`}
              >
                <div className="w-12 h-12 flex-shrink-0">
                  {net.image ? (
                    <img src={net.image} alt={net.name} className="w-full h-full object-contain rounded-md" />
                  ) : (
                    <div className="w-full h-full bg-gray-200 rounded-md flex items-center justify-center text-xs font-bold text-gray-500">
                      {net.name.substring(0, 2)}
                    </div>
                  )}
                </div>
                <span className={`text-lg font-medium text-[var(--ink)]`}>{net.public_name || net.name}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── STEP: Phone selection (deposit-style) ── */}
      {internalStep === 'phone' && selectedPaymentNetwork && (
        <div className="space-y-6">
          <h3 className={`text-lg font-bold text-[var(--ink)]`}>
            5. Choisissez ou enregistrez votre numéro {selectedPaymentNetwork.public_name || selectedPaymentNetwork.name}
          </h3>

          {phoneLoading ? (
            <div className="flex justify-center py-12">
              <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600" />
            </div>
          ) : (
            <>
              <div className="space-y-3">
                {filterPhonesForNetwork(userPhones, selectedPaymentNetwork.id).map((phone) => (
                  <div
                    key={phone.id}
                    onClick={() => setSelectedPhone(phone)}
                    className={`flex items-center justify-between bg-[var(--soft-surface)] border rounded-2xl px-4 py-4 cursor-pointer transition-all
                      ${selectedPhone?.id === phone.id
                        ? 'border-[#1f4e9c] bg-[var(--info-tint)]'
                        : 'border-[var(--soft-line)] hover:border-transparent'
                      }`}
                  >
                    <div className="flex items-center gap-4">
                      <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-[14px] bg-[var(--info-tint)] text-[var(--info)]">
                        <Phone className="h-5 w-5" />
                      </div>
                      <span className={`text-lg font-medium text-[var(--ink)]`}>
                        {formatPhone(phone.phone)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {selectedPhone?.id === phone.id && (
                        <CheckCircle size={20} className="text-blue-500" />
                      )}
                      <button
                        onClick={(e) => { e.stopPropagation(); handleDeletePhone(phone.id); }}
                        className="p-2 text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-xl transition"
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Add phone */}
              {showAddPhone ? (
                <div className={`p-4 rounded-2xl border border-[var(--soft-line)] bg-[var(--soft-muted)]`}>
                  <p className={`text-sm font-medium mb-3 text-[var(--ink)]`}>
                    Ajouter un numéro {selectedPaymentNetwork.public_name}
                  </p>
                  <div className="flex gap-3">
                    <div className={`flex items-center gap-2 px-3 rounded-2xl border border-[var(--soft-line)] bg-[var(--soft-surface)]`}>
                      <span className="text-xl">{getCountryFlag(selectedPaymentNetwork.indication)}</span>
                      <span className={`font-bold text-[var(--ink)]`}>{selectedPaymentNetwork.indication || '+225'}</span>
                    </div>
                    <input
                      type="tel"
                      value={newPhoneNumber}
                      onChange={(e) => setNewPhoneNumber(e.target.value.replace(/\D/g, ''))}
                      placeholder="Numéro de téléphone"
                      className={`flex-1 px-4 py-3 rounded-2xl border outline-none border-[var(--soft-line)] bg-white text-[var(--ink)]`}
                    />
                  </div>
                  <div className="flex gap-3 mt-3">
                    <button
                      onClick={() => { setShowAddPhone(false); setNewPhoneNumber(''); }}
                      className={`flex-1 py-3 rounded-2xl border font-bold border-[var(--soft-line)] text-[var(--ink-2)]`}
                    >
                      Annuler
                    </button>
                    <button
                      onClick={handleAddPhone}
                      className="soft-press flex-1 rounded-2xl bg-[#1f4e9c] py-3 font-semibold text-white"
                    >
                      Enregistrer
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => setShowAddPhone(true)}
                  className="soft-press flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl border-[1.5px] border-dashed border-[#1f4e9c]/35 bg-[var(--info-tint)] text-[15px] font-semibold text-[var(--info)]"
                >
                  <Plus size={24} strokeWidth={2.5} />
                  Ajouter un numéro
                </button>
              )}
            </>
          )}
        </div>
      )}

      {/* ── STEP: Amounts (new final step) ── */}
      {internalStep === 'amounts' && (
        <>
          <div className="mb-6">
            <h2 className={`text-xl font-bold text-[var(--ink)]`}>6. Entrez les montants</h2>
            {selectedPhone && (
              <p className={`text-sm mt-1 text-[var(--ink-2)]`}>
                Paiement via {selectedPaymentNetwork?.public_name} — {formatPhone(selectedPhone.phone)}
              </p>
            )}
          </div>

          <div className="space-y-4 mb-6">
            <div className={`p-4 rounded-2xl border bg-[var(--soft-surface)] border-[var(--soft-line)]`}>
              <label className="block mb-1 text-sm text-gray-500">Quantité de {crypto.name} à {transactionType === 'buy' ? 'acheter' : 'vendre'}</label>
              <input
                type="number"
                value={quantity}
                onChange={(e) => handleQuantityChange(e.target.value)}
                placeholder="0"
                className={`w-full bg-transparent outline-none text-xl font-medium text-[var(--ink)]`}
              />
            </div>

            <div className={`p-4 rounded-2xl border bg-[var(--soft-surface)] border-[var(--soft-line)]`}>
              <label className="block mb-1 text-sm text-gray-500">Montant équivalent (F CFA)</label>
              <input
                type="number"
                value={amount}
                onChange={(e) => handleAmountChange(e.target.value)}
                placeholder="0"
                className={`w-full bg-transparent outline-none text-xl font-medium text-[var(--ink)]`}
              />
            </div>
            <p className="text-xs text-gray-400 pl-1">1000 F - 60000 F</p>
          </div>
        </>
      )}

      {/* Error message */}
      {error && (
        <div className="mt-4 mb-4 p-3 bg-red-50 border border-red-200 text-red-600 rounded-xl text-sm font-medium">
          {error}
        </div>
      )}

      {/* Action button — hidden on payment_network step (auto-selects) */}
      {internalStep !== 'payment_network' && (
        <button
          onClick={handleContinue}
          className={`soft-press mt-6 h-[52px] w-full rounded-2xl bg-[#1f4e9c] text-[15px] font-semibold text-white shadow-[0_8px_20px_-8px_rgba(31,78,156,0.55)] ${loading ? 'opacity-70 cursor-not-allowed' : ''}`}
          disabled={loading}
        >
          {loading ? t('Traitement...') : (internalStep === 'amounts' ? 'Confirmer' : 'Continuer')}
        </button>
      )}
    </div>
  );
}

// Simple Modal Component
function Modal({ children, onClose, theme }: { children: React.ReactNode; onClose: () => void; theme: { mode: string } }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backdropFilter: 'blur(5px)', backgroundColor: 'rgba(0,0,0,0.5)' }}>
      <div className={`bg-white dark:bg-slate-800 rounded-2xl shadow-2xl w-full max-w-md relative overflow-hidden`}>
        <button onClick={onClose} className="absolute top-2 right-3 text-2xl text-gray-500">&times;</button>
        {children}
      </div>
    </div>
  );
}