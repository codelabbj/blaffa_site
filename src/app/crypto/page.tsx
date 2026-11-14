"use client";

import React, { useEffect, useState } from "react";
import api, { isConnectionError as checkConnectionError } from "@/lib/axios";
import { useTheme } from "@/components/ThemeProvider";
import { useTranslation } from "react-i18next";
import CryptoTransactionForm from '@/components/CryptoTransactionForm';
import { CheckCircle, AlertTriangle, ArrowLeft, Loader2 } from 'lucide-react';
import { getCache, setCache, CACHE_KEYS } from '@/lib/cache';
import ConnectionError from '@/components/ConnectionError';


const NETWORK_API = "/blaffa/network/";
const CRYPTO_NETWORK_API = "/betpay/crypto-network/";

interface Crypto {
  id: number;
  public_amount: number;
  created_at: string;
  updated_at: string;
  logo: string;
  code: string;
  name: string;
  amount: string;
  symbol: string;
  sale_adress?: string;
}

interface CryptoNetwork {
  id: number;
  name: string;
  symbol: string;
  logo: string;
  is_active: boolean;
  address?: string;
  fee?: string | number;
  crypto: { id: number; name: string };
}

interface Network {
  id: string;
  name: string;
  public_name: string;
  country_code?: string;
  indication?: string;
  image?: string;
}

const CRYPTO_API = "https://api.blaffa.net/blaffa/crypto";
const CHECK_USER_STATUS_API = "https://api.blaffa.net/auth/check-user-account-status";
const UPLOAD_API = "https://api.blaffa.net/blaffa/upload/file";


export default function CryptoPage() {
  const { t, i18n } = useTranslation();
  const { theme } = useTheme();
  const [cryptos, setCryptos] = useState<Crypto[]>([]);
  const [loading, setLoading] = useState(() => {
    const cachedBuy = getCache(CACHE_KEYS.CRYPTOS_BUY);
    const cachedSale = getCache(CACHE_KEYS.CRYPTOS_SALE);
    return !(cachedBuy || cachedSale);
  });
  const [error, setError] = useState<string | null>(null);
  const [isConnectionError, setIsConnectionError] = useState(false);
  const [showVerifyModal, setShowVerifyModal] = useState(false);
  const [userVerified, setUserVerified] = useState<boolean | null>(() => getCache<boolean>(CACHE_KEYS.USER_STATUS));
  const [userId, setUserId] = useState<string>(() => {
    if (typeof window !== 'undefined') return localStorage.getItem("userId") || "";
    return "";
  });
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [userImage, setUserImage] = useState<File | null>(null);
  const [cardImage, setCardImage] = useState<File | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [selectedCrypto, setSelectedCrypto] = useState<Crypto | null>(null);
  const [showTypeModal, setShowTypeModal] = useState(true); // Show Buy/Sell modal first
  const [typeTrans, setTypeTrans] = useState<string | null>(null); // 'buy' or 'sale'
  const [cryptoNetworks, setCryptoNetworks] = useState<CryptoNetwork[]>([]);
  const [selectedCryptoNetwork, setSelectedCryptoNetwork] = useState<CryptoNetwork | null>(null);
  const [paymentNetworks, setPaymentNetworks] = useState<Network[]>([]);
  const [networkStep, setNetworkStep] = useState<'crypto' | 'crypto-network' | 'details'>('crypto');

  // Fetch cryptos only if typeTrans is selected
  const fetchCryptos = async () => {
    if (!typeTrans) return;

    setError(null);
    setIsConnectionError(false);

    // Try cache first
    const cacheKey = typeTrans === 'buy' ? CACHE_KEYS.CRYPTOS_BUY : CACHE_KEYS.CRYPTOS_SALE;
    const cachedCryptos = getCache<Crypto[]>(cacheKey);
    if (cachedCryptos) {
      setCryptos(cachedCryptos);
      setLoading(false);
    } else {
      if (cryptos.length === 0) setLoading(true);
    }

    try {
      const token = localStorage.getItem("accessToken");
      const response = await api.get(CRYPTO_API + `?type_trans=${typeTrans}`, {
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      const results = Array.isArray(response.data.results) ? response.data.results : [];
      setCryptos(results);
      setCache(cacheKey, results);
    } catch (err) {
      console.error('Error fetching cryptos:', err);
      if (checkConnectionError(err)) {
        setIsConnectionError(true);
      } else {
        setError(t("Failed to fetch cryptocurrencies"));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Try to load user verification status from cache
    const cachedVerified = getCache<boolean>(CACHE_KEYS.USER_STATUS);
    if (cachedVerified !== null) {
      setUserVerified(cachedVerified);
    }

    fetchCryptos();

    // Get userId from localStorage (assuming it's stored there)
    const uid = localStorage.getItem("userId");
    if (uid) {
      setUserId(uid);
    } else {
      // Fallback: fetch user profile if accessToken exists
      const token = localStorage.getItem("accessToken");
      if (token) {
        api.get("/auth/me", {
          headers: { Authorization: `Bearer ${token}` },
        })
          .then(res => {
            const profile = res.data;
            if (profile && profile.id) {
              localStorage.setItem("userId", profile.id.toString());
              setUserId(profile.id.toString());
            }
          })
          .catch(() => { });
      }
    }

    // Fetch payment networks
    const cachedPaymentNetworks = getCache<Network[]>(CACHE_KEYS.PAYMENT_NETWORKS);
    if (cachedPaymentNetworks) {
      setPaymentNetworks(cachedPaymentNetworks);
    }

    api.get(NETWORK_API)
      .then(res => {
        if (Array.isArray(res.data)) setPaymentNetworks(res.data);
      })
      .catch(() => {});
    // Force language to French
    i18n.changeLanguage('fr');
    // eslint-disable-next-line no-console
    console.log('Current language:', i18n.language, 'Back:', t('Back'));
  }, [i18n.language, typeTrans]);

  // Check user verification status ONCE per mount, when userId is available
  useEffect(() => {
    if (!userId) return;
    let isMounted = true;
    const checkStatus = async () => {
      setStatusLoading(true);
      try {
        const token = localStorage.getItem("accessToken");
        const response = await fetch(CHECK_USER_STATUS_API, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ user_id: userId }),
        });
        const data = await response.json();
        const verified = data.is_verified ?? data.is_verify ?? false;
        if (isMounted) setUserVerified(!!verified);
      } catch {
        if (isMounted) setUserVerified(false);
      } finally {
        if (isMounted) setStatusLoading(false);
      }
    };
    checkStatus();
    return () => { isMounted = false; };
  }, [userId]);

  // When user selects a crypto — fetch its networks then show network step
  const handleCryptoSelect = async (crypto: Crypto) => {
    if (!userId) {
      setError(t("User ID not found. Please log in."));
      return;
    }
    if (!userVerified) {
      setShowVerifyModal(true);
      return;
    }
    setSelectedCrypto(crypto);
    
    // Try to load crypto networks from cache
    const cachedCryptoNetworks = getCache<CryptoNetwork[]>(CACHE_KEYS.CRYPTO_NETWORKS);
    if (cachedCryptoNetworks) {
      const filtered = cachedCryptoNetworks.filter(
        (n: CryptoNetwork) => n.crypto?.id === crypto.id && n.is_active
      );
      if (filtered.length > 0) {
        setCryptoNetworks(filtered);
        setNetworkStep('crypto-network');
        // We still fetch fresh ones in background but don't show loader if we have data
      } else {
        if (cryptoNetworks.length === 0) setLoading(true);
      }
    } else {
      if (cryptoNetworks.length === 0) setLoading(true);
    }

    try {
      const token = localStorage.getItem("accessToken");
      const response = await api.get(CRYPTO_NETWORK_API, {
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      });
      const all = Array.isArray(response.data.results)
        ? response.data.results
        : Array.isArray(response.data)
        ? response.data
        : [];
      const filtered = all.filter(
        (n: CryptoNetwork) => n.crypto?.id === crypto.id && n.is_active
      );
      setCryptoNetworks(filtered);
      setCache(CACHE_KEYS.CRYPTO_NETWORKS, all); // Update global crypto networks cache
      setNetworkStep('crypto-network');
    } catch (err) {
      if (checkConnectionError(err)) {
        setIsConnectionError(true);
      } else if (cryptoNetworks.length === 0) {
        setError(t("Failed to fetch crypto networks."));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCryptoNetworkSelect = (network: CryptoNetwork) => {
    setSelectedCryptoNetwork(network);
    setNetworkStep('details');
  };

  const handleFormBack = () => {
    if (networkStep === 'details') {
      setNetworkStep('crypto-network');
      setSelectedCryptoNetwork(null);
    } else if (networkStep === 'crypto-network') {
      setNetworkStep('crypto');
      setSelectedCrypto(null);
      setCryptoNetworks([]);
    }
  };

  // Handle image upload
  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploading(true);
    setUploadError(null);
    if (!userImage || !cardImage) {
      setUploadError(t("Please select both images."));
      setUploading(false);
      return;
    }
    try {
      const formData = new FormData();
      // Try different field name combinations
      // Option 1: Both files with same field name (array)
      // formData.append("user_card[]", userImage);
      // formData.append("user_card[]", cardImage);

      // Option 2: Individual field names (matching server response)
      formData.append("file", userImage);
      formData.append("image", cardImage);

      // Option 3: Try with different field names (uncomment if others don't work)
      // formData.append("user_image", userImage);
      // formData.append("card_image", cardImage);

      // Debug: Log FormData contents
      console.log("FormData contents:");
      for (const pair of formData.entries()) {
        console.log(pair[0] + ':', pair[1]);
      }

      const token = localStorage.getItem("accessToken");

      // Use fetch directly to avoid axios header conflicts
      const response = await fetch(UPLOAD_API, {
        method: 'POST',
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: formData,
      });

      // Debug: Log response details
      console.log("Response status:", response.status);
      console.log("Response headers:", Object.fromEntries(response.headers.entries()));

      if (!response.ok) {
        const errorText = await response.text();
        console.error("Error response body:", errorText);
        throw new Error(`Upload failed: ${response.status} ${response.statusText}`);
      }

      const result = await response.json();
      console.log("Upload response:", result);

      setShowVerifyModal(false);
      setSuccessMessage(t("Images uploaded. Please wait for admin verification."));
      setShowSuccessModal(true);
      setUserVerified(false);
    } catch (error) {
      console.error("Upload error:", error);
      setUploadError(t("Failed to upload images. Try again."));
    } finally {
      setUploading(false);
    }
  };

  // Top right status button
  const renderStatusButton = () => {
    // Mobile: fixed at top right, Desktop: normal
    const baseClass =
      'rounded-full flex items-center justify-center shadow-md transition-all';
    const sizeClass = 'w-9 h-9 text-xl';
    const mobileClass =
      'fixed top-3 right-3 z-50 sm:static sm:top-auto sm:right-auto';
    if (statusLoading)
      return (
        <span
          className={`${baseClass} ${sizeClass} ${mobileClass} bg-gray-300 animate-spin text-blue-500`}
          title={t("Checking...")}
        >
          <Loader2 />
        </span>
      );
    if (userVerified === true)
      return (
        <span
          className={`${baseClass} ${sizeClass} ${mobileClass} bg-green-500 text-white`}
          title={t("Verified")}
        >
          <CheckCircle />
        </span>
      );
    return (
      <span
        className={`${baseClass} ${sizeClass} ${mobileClass} bg-yellow-400 text-white`}
        title={t("Not Verified")}
      >
        <AlertTriangle />
      </span>
    );
  };

  return (
    <div className={`min-h-screen bg-[var(--soft-surface)] pt-[env(safe-area-inset-top)] flex flex-col items-center`}>
      {/* Buy/Sell Modal */}
      {showTypeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm px-2 sm:px-0">
          <div className={`bg-[var(--soft-surface)] rounded-2xl shadow-2xl p-6 sm:p-8 w-full max-w-xs sm:max-w-md relative flex flex-col items-center`}>
            <h2 className="text-lg sm:text-xl font-bold mb-4 text-center">{t("Choose Transaction Type")}</h2>
            <div className="flex flex-col gap-4 w-full">
              <button
                className="w-full px-6 py-3 bg-green-600 text-white rounded-lg text-lg font-semibold hover:bg-green-700 transition-all"
                onClick={() => {
                  setTypeTrans('buy');
                  setShowTypeModal(false);
                }}
              >
                {t("Buy Crypto")}
              </button>
              <button
                className="w-full px-6 py-3 bg-yellow-500 text-white rounded-lg text-lg font-semibold hover:bg-yellow-600 transition-all"
                onClick={() => {
                  setTypeTrans('sale');
                  setShowTypeModal(false);
                }}
              >
                {t("Sell Crypto")}
              </button>
            </div>
          </div>
        </div>
      )}
      <div className="w-full px-6 pt-4">
        <div className="flex items-center gap-4 mb-8">
          <button
            onClick={() => window.history.back()}
            className={`p-2 -ml-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-[var(--ink)]`}
          >
            <ArrowLeft className="text-xl" />
          </button>
          <h1 className={`text-xl font-bold tracking-tight text-[var(--ink)]`}>{t("Cryptocurrencies")}</h1>
          <div className="ml-auto">{renderStatusButton()}</div>
        </div>
        {error && <div className="mb-4 p-3 sm:p-4 bg-red-100 border border-red-400 text-red-700 rounded text-sm sm:text-base">{error}</div>}
        {/* Only show crypto list if typeTrans is selected and modal is closed */}
        {typeTrans && !showTypeModal && (isConnectionError ? (
          <ConnectionError onRetry={fetchCryptos} />
        ) : networkStep === 'details' && selectedCrypto && selectedCryptoNetwork ? (
          <>
            <CryptoTransactionForm
              isVerified={userVerified === true}
              crypto={selectedCrypto}
              typeTrans={typeTrans as 'buy' | 'sale'}
              selectedCryptoNetwork={selectedCryptoNetwork}
              paymentNetworks={paymentNetworks}
              onBack={handleFormBack}
            />
          </>
        ) : networkStep === 'crypto-network' && selectedCrypto ? (
          <>
            <button
              className={`mb-4 flex items-center gap-2 rounded-lg shadow-sm font-semibold transition-all px-2 py-1 sm:px-4 sm:py-2 text-base sm:text-lg bg-[var(--info-tint)] text-[var(--info)] hover:bg-[var(--info-tint)]`}
              style={{ border: `1px solid ${theme.colors.accent}` }}
              onClick={handleFormBack}
            >
              <ArrowLeft className="text-lg sm:mr-2" />
              <span className="hidden sm:inline">{t('Back to Cryptos')}</span>
            </button>
            <h2 className={`text-lg font-bold mb-4 text-[var(--ink)]`}>2. {t('Select Blockchain Network')}</h2>
            <div className="space-y-3">
              {cryptoNetworks.length > 0 ? cryptoNetworks.map((network) => (
                <div
                  key={network.id}
                  onClick={() => handleCryptoNetworkSelect(network)}
                  className={`flex items-center gap-4 p-4 rounded-xl border cursor-pointer transition-all border-[var(--soft-line)] hover:bg-[var(--soft-muted)]`}
                >
                  <div className="w-10 h-10 flex-shrink-0">
                    {network.logo ? (
                      <img src={network.logo} alt={network.name} className="w-full h-full object-contain rounded-md" />
                    ) : (
                      <div className="w-full h-full bg-gray-200 rounded-md flex items-center justify-center text-xs font-bold text-gray-500">{network.symbol}</div>
                    )}
                  </div>
                  <div className="flex flex-col">
                    <span className={`text-base font-bold text-[var(--ink)]`}>{network.name}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-sm text-gray-500">{network.symbol}</span>
                      {network.fee && (
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium bg-[var(--info-tint)] text-[var(--info)]`}>
                          Frais: {network.fee}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )) : (
                <div className={`p-8 text-center rounded-xl border border-dashed border-[var(--soft-line)]`}>
                  <p className={theme.colors.d_text}>{t('No network available for this crypto.')}</p>
                </div>
              )}
            </div>
          </>
        ) : loading ? (
          <div className="flex items-center justify-center min-h-[200px] sm:min-h-[300px]">
            <div className="animate-spin rounded-full h-10 w-10 sm:h-12 sm:w-12 border-4 border-blue-500/30 border-t-blue-500"></div>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
            {cryptos.map((crypto) => (
              <div
                key={crypto.id}
                className={`group relative overflow-hidden ${theme.colors.s_background} border border-slate-600/30 rounded-2xl p-4 sm:p-6 flex flex-col items-center shadow-md hover:scale-[1.03] active:scale-95 transition-all duration-200 cursor-pointer`}
                onClick={() => handleCryptoSelect(crypto)}
              >
                <img src={crypto.logo} alt={crypto.name} className="w-10 h-10 sm:w-12 sm:h-12 object-contain mb-3 sm:mb-4 rounded-full border border-slate-300 dark:border-slate-600 bg-white dark:bg-gray-800" />
                <div className="font-bold text-base sm:text-lg mb-1 sm:mb-2 text-center">{crypto.name}</div>
                <div className="text-slate-400 text-xs sm:text-sm mb-1">{crypto.symbol}</div>
                <div className={`font-mono text-2xl sm:text-3xl font-extrabold text-[var(--ink)]`}>{crypto.public_amount}xof</div>
              </div>
            ))}
          </div>
        ))}

        {/* Verification Modal */}
        {showVerifyModal && !userVerified && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm px-2 sm:px-0">
            <div className={`bg-[var(--soft-surface)] rounded-2xl shadow-2xl p-4 sm:p-8 w-full max-w-xs sm:max-w-md relative`}>
              <h2 className="text-lg sm:text-xl font-bold mb-3 sm:mb-4 text-center">{t("Account Verification Required")}</h2>
              <form onSubmit={handleUpload}>
                <div className="mb-3 sm:mb-4">
                  <label className="block mb-1 sm:mb-2 text-sm sm:text-base font-semibold">{t("Upload your image (face)")}</label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={e => setUserImage(e.target.files?.[0] || null)}
                    className="w-full text-xs sm:text-sm border rounded p-2"
                  />
                  {userImage && (
                    <div className="mt-2 flex justify-center">
                      <img src={URL.createObjectURL(userImage)} alt="Preview" className="h-20 w-20 object-cover rounded shadow" />
                    </div>
                  )}
                </div>
                <div className="mb-3 sm:mb-4">
                  <label className="block mb-1 sm:mb-2 text-sm sm:text-base font-semibold">{t("Upload your card image (ID card)")}</label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={e => setCardImage(e.target.files?.[0] || null)}
                    className="w-full text-xs sm:text-sm border rounded p-2"
                  />
                  {cardImage && (
                    <div className="mt-2 flex justify-center">
                      <img src={URL.createObjectURL(cardImage)} alt="Preview" className="h-20 w-20 object-cover rounded shadow" />
                    </div>
                  )}
                </div>
                {uploadError && <div className="mb-2 text-red-600 text-xs sm:text-sm text-center">{uploadError}</div>}
                <div className="flex flex-col sm:flex-row gap-2 sm:gap-4 mt-4">
                  <button
                    type="button"
                    className="w-full sm:flex-1 px-4 py-2 bg-gray-400 dark:bg-slate-700 rounded hover:bg-gray-300 dark:hover:bg-slate-600 text-sm sm:text-base"
                    onClick={() => setShowVerifyModal(false)}
                    disabled={uploading}
                  >
                    {t("Cancel")}
                  </button>
                  <button
                    type="submit"
                    className="w-full sm:flex-1 px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 text-sm sm:text-base"
                    disabled={uploading}
                  >
                    {uploading ? t("Uploading...") : t("Upload & Submit")}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Success Modal */}
        {showSuccessModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm px-2 sm:px-0">
            <div className={`bg-[var(--soft-surface)] rounded-2xl shadow-2xl p-6 sm:p-8 w-full max-w-xs sm:max-w-md relative`}>
              <h2 className="text-lg sm:text-xl font-bold mb-4 text-center text-green-600">{t("Success")}</h2>
              <div className="mb-6 text-center text-base sm:text-lg">{successMessage}</div>
              <div className="flex justify-center">
                <button
                  className="px-6 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 text-base"
                  onClick={() => setShowSuccessModal(false)}
                >
                  {t("Close")}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
} 