// pages/withdraw.js


'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
//import Head from 'next/head';
//import axios from 'axios';
import { useTranslation } from 'react-i18next';
// import styles from '../styles/Withdraw.module.css';
//import DashboardHeader from '@/components/DashboardHeader';
import { useTheme } from '../../components/ThemeProvider';
import { CheckCircle, Phone, XCircle, AlertTriangle, ExternalLink, Smartphone, Copy, Trash2, Gamepad2, Info, KeyRound, PlayCircle, ArrowRight } from 'lucide-react';
import {
  AddButton, AmountField, Card, ChoiceTile, EmptyState, FieldLabel, FlowProgress, IconButton, IconTile, LogoBox, Notice,
  OptionRow, PageHeader, PrimaryButton, Screen, Sheet, StepTitle, SummaryRow, TextField, TransactionRowSkeleton, formatXof,
} from '@/components/ui/kit';
import api, { isConnectionError as checkConnectionError } from '@/lib/axios';
import DashboardHeader from '@/components/DashboardHeader';
import { getCache, setCache, CACHE_KEYS } from '@/lib/cache';
import {
  filterWithdrawPlatforms,
  filterPhonesForNetwork,
  filterIdsForPlatform,
  bootstrapTransactionEssentials,
  upsertUserPhoneInCache,
  removeUserPhoneFromCache,
  removeSavedIdFromCache,
} from '@/lib/transaction-data';
import ConnectionError from '@/components/ConnectionError';
import { formatPhoneForApi, formatPhoneForDisplay } from '@/lib/phone-format';


interface Network {
  id: string;
  name: string;
  public_name?: string;
  country_code?: string;
  indication?: string;
  placeholder?: string;
  image?: string;
  with_fee?: boolean;
  fee_percent?: number;
  deposit_message?: string;
  tape_code?: string;
}

interface App {
  id: string;
  name: string;
  public_name?: string;
  image?: string;
  is_active?: boolean;
  hash?: string;
  cashdeskid?: string;
  cashierpass?: string;
  order?: string | null;
  city?: string;
  street?: string;
  deposit_tuto_content?: string;
  deposit_link?: string;
  withdrawal_tuto_content?: string;
  withdrawal_link?: string;
  why_withdrawal_fail?: string;
  minimum_withdrawal?: number;
  maximum_withdrawal?: number;
  minimun_with?: string;
  max_win?: string;
  deposit_message?: string;
  enable?: boolean;
  active_for_deposit?: boolean;
  active_for_with?: boolean;
}

// Updated IdLink interface to match the structure from deposit/page.tsx
interface IdLink {
  id: string;
  user: string;
  link: string; // This is the saved bet ID
  app_name: App; // This should be the full App object
}

interface Transaction {
  id: string;
  amount?: number;
  type_trans: string;
  status: string;
  reference: string;
  created_at: string;
  network?: Network;
  app?: App;
  phone_number?: string;
  user_app_id?: string;
  error_message?: string;
  withdriwal_code?: string;
  ussd_code?: string;
  transaction_link?: string;
  payment_phone?: string;
}

interface TransactionDetail {
  transaction: Transaction;
}

interface UserPhone {
  id: string;
  phone: string;
  network: number;
  network_name?: string;
  is_default?: boolean;
}

// interface ErrorResponse {
//   data?: {
//     [key: string]: string[] | string | undefined;
//     detail?: string;
//     message?: string;
//   };
//   status?: number;
// }

export default function Withdraw() {
  const router = useRouter();
  const { t } = useTranslation();
  const [currentStep, setCurrentStep] = useState<'selectId' | 'selectNetwork' | 'selectPhone' | 'manageBetId' | 'enterDetails' | 'addPhone' | 'summary' | 'withdrawHelp'>('selectId');
  const [selectedPlatform, setSelectedPlatform] = useState<App | null>(null);
  const [platforms, setPlatforms] = useState<App[]>(() =>
    filterWithdrawPlatforms<App>(getCache<App[]>(CACHE_KEYS.WITHDRAW_PLATFORMS) || [])
  );
  const [selectedNetwork, setSelectedNetwork] = useState<Network | null>(null);
  const [formData, setFormData] = useState({
    withdrawalCode: '',
    phoneNumber: '',
    betid: '',
    amount: '',
  });

  const [validationErrors, setValidationErrors] = useState({
    amount: '',
    withdrawalCode: '',
    phoneNumber: '',
  });

  const [networks, setNetworks] = useState<Network[]>(() => {
    const cachedWithdrawNetworks = getCache<Network[]>(CACHE_KEYS.WITHDRAW_NETWORKS) || [];
    console.log('💸 [Withdraw Page] Initial Networks from Cache:', cachedWithdrawNetworks);
    return cachedWithdrawNetworks;
  });
  const [savedAppIds, setSavedAppIds] = useState<IdLink[]>(() => getCache<IdLink[]>(CACHE_KEYS.SAVED_IDS) || []);
  const [loading, setLoading] = useState(() => {
    const cachedPlatforms = getCache(CACHE_KEYS.WITHDRAW_PLATFORMS);
    const cachedNetworks = getCache(CACHE_KEYS.WITHDRAW_NETWORKS);
    return !(cachedPlatforms || cachedNetworks);
  });
  const [error, setError] = useState('');
  const [isConnectionError, setIsConnectionError] = useState(false);
  const [success, setSuccess] = useState('');
  const { theme } = useTheme();
  const [selectedBetId, setSelectedBetId] = useState<string | null>(null);
  // const [showInfoDropdown, setShowInfoDropdown] = useState(false);

  // Phone number management state
  const [userPhones, setUserPhones] = useState<UserPhone[]>(() => getCache<UserPhone[]>(CACHE_KEYS.USER_PHONES) || []);
  const [selectedPhone, setSelectedPhone] = useState<UserPhone | null>(null);
  const [phoneLoading, setPhoneLoading] = useState(false);
  const [showAddPhoneModal, setShowAddPhoneModal] = useState(false);
  const [showEditPhoneModal, setShowEditPhoneModal] = useState(false);
  const [phoneToEdit, setPhoneToEdit] = useState<UserPhone | null>(null);
  const [newPhoneNumber, setNewPhoneNumber] = useState('');

  const [lastTransaction, setLastTransaction] = useState<Transaction | null>(null);
  const [pendingTxNotice, setPendingTxNotice] = useState(false);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);

  const [transactionLink, setTransactionLink] = useState<string | null>(null);
  const [showTransactionModal, setShowTransactionModal] = useState(false);
  const [showWaveModal, setShowWaveModal] = useState(false);
  const [dynamicMaxWithdrawal, setDynamicMaxWithdrawal] = useState<number | null>(null);
  const [networkBalanceMessage, setNetworkBalanceMessage] = useState('');

  // Get user phones for a specific network from the global cached list (no API call needed)
  const fetchUserPhones = (networkId?: string): UserPhone[] => {
    const allPhones = getCache<UserPhone[]>(CACHE_KEYS.USER_PHONES) || userPhones;
    return filterPhonesForNetwork(allPhones, networkId);
  };

  const addUserPhone = async (phone: string, networkId: string): Promise<UserPhone | null> => {
    const token = localStorage.getItem('accessToken');
    if (!token) return null;

    try {
      const response = await api.post('/blaffa/user-phone/', {
        phone: phone,
        network: networkId
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (response.status === 201) {
        return response.data;
      }
      return null;
    } catch (error) {
      console.error('Error adding user phone:', error);
      return null;
    }
  };

  const updateUserPhone = async (phoneId: string, phone: string): Promise<UserPhone | null> => {
    const token = localStorage.getItem('accessToken');
    if (!token) return null;

    try {
      const response = await api.patch(`/blaffa/user-phone/${phoneId}/`, {
        phone: phone
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (response.status === 200) {
        return response.data;
      }
      return null;
    } catch (error) {
      console.error('Error updating user phone:', error);
      return null;
    }
  };

  const deleteUserPhone = async (phoneId: string): Promise<boolean> => {
    const token = localStorage.getItem('accessToken');
    if (!token) return false;

    try {
      const response = await api.delete(`/blaffa/user-phone/${phoneId}/`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      return response.status === 204;
    } catch (error) {
      console.error('Error deleting user phone:', error);
      return false;
    }
  };

  const handleAddPhone = async () => {
    if (!selectedNetwork || !newPhoneNumber.trim()) return;

    setError('');
    const formattedPhone = formatPhoneForApi(newPhoneNumber, selectedNetwork?.indication);

    const addedPhone = await addUserPhone(formattedPhone, selectedNetwork.id);
    if (addedPhone) {
      setUserPhones(upsertUserPhoneInCache(addedPhone) as UserPhone[]);
      setNewPhoneNumber('');
      return true;
    } else {
      setError(t('Failed to add phone number'));
      return false;
    }
  };

  // Fetch networks and saved app IDs on component mount
  const fetchData = async () => {
    const token = localStorage.getItem('accessToken');
    setError('');
    setIsConnectionError(false);

    // 1. Load from cache immediately
    const cachedSettings = getCache<any>(CACHE_KEYS.SETTINGS);
    const cachedWithdrawNetworks = getCache<Network[]>(CACHE_KEYS.WITHDRAW_NETWORKS) || [];
    console.log('💸 [Withdraw Page] fetchData - Networks from Cache:', cachedWithdrawNetworks);
    const cachedIds = getCache<IdLink[]>(CACHE_KEYS.SAVED_IDS);
    const cachedPlatforms = getCache<App[]>(CACHE_KEYS.WITHDRAW_PLATFORMS);
    const cachedPhones = getCache<UserPhone[]>(CACHE_KEYS.USER_PHONES);

    if (cachedWithdrawNetworks) setNetworks(cachedWithdrawNetworks);
    if (cachedIds) setSavedAppIds(cachedIds);
    if (cachedPlatforms) setPlatforms(filterWithdrawPlatforms<App>(cachedPlatforms));
    if (cachedPhones) setUserPhones(cachedPhones);

    // Only show loading if we don't have essential data from cache yet
    if (cachedWithdrawNetworks.length === 0 || !cachedPlatforms) setLoading(true);

    // 2. Settings check (Exception: Always fetch fresh)
    try {
      const settingsRes = await api.get('/blaffa/v2/setting/');
      const settings = Array.isArray(settingsRes.data) ? settingsRes.data[0] : settingsRes.data;
      if (settings) {
        setCache(CACHE_KEYS.SETTINGS, settings);
        if (Object.prototype.hasOwnProperty.call(settings, 'withdraw_enable') && !settings.withdraw_enable) {
          router.push('/dashboard');
          return;
        }
      }
    } catch (e) {
      console.error('Error checking settings:', e);
      if (checkConnectionError(e)) {
        if (cachedWithdrawNetworks.length === 0) setIsConnectionError(true);
      }
    }

    // 3. Last Transaction check (Exception: Always fetch fresh)
    try {
      if (token) {
        const lastTx = await fetchLastTransaction();
        if (lastTx?.status === 'pending') {
          setPendingTxNotice(true);
        } else {
          setLastTransaction(null);
          setPendingTxNotice(false);
        }
      }
    } catch (err) {
      console.error('Error fetching last transaction:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    const token = localStorage.getItem('accessToken');
    if (!token) return;
    const cachedNetworks = getCache(CACHE_KEYS.WITHDRAW_NETWORKS);
    const cachedPhones = getCache(CACHE_KEYS.USER_PHONES);
    const cachedIds = getCache(CACHE_KEYS.SAVED_IDS);
    if (!cachedNetworks || !cachedPhones || !cachedIds) {
      bootstrapTransactionEssentials().then(() => fetchData());
    }
  }, []);

  // Countdown timer logic
  useEffect(() => {
    if (timeLeft === null || timeLeft <= 0) return;

    const timer = setInterval(() => {
      setTimeLeft(prev => {
        if (prev === null || prev <= 1) {
          clearInterval(timer);
          // Auto-cancel/reset when expired
          setLastTransaction(null);
          setPendingTxNotice(false);
          setCurrentStep('selectId');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [timeLeft]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // Auto-hide error messages after 20 seconds
  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => {
        setError('');
      }, 20000); // 20 seconds

      return () => clearTimeout(timer);
    }
  }, [error]);

  const formatPhoneWithCountryCode = (phoneNumber: string): string =>
    formatPhoneForDisplay(phoneNumber, selectedNetwork?.indication);

  // Strip indication from phone number for transaction requests
  const stripPhoneIndication = (phoneNumber: string): string => {
    if (!selectedNetwork?.indication || !phoneNumber) return phoneNumber;

    const indication = selectedNetwork.indication;

    // Remove + prefix from indication for comparison
    const indicationWithoutPlus = indication.replace('+', '');

    // If phone starts with +, remove the indication part
    if (phoneNumber.startsWith('+')) {
      if (phoneNumber.startsWith(indication)) {
        return phoneNumber.substring(indication.length);
      }
    }

    // If phone starts with indication without +, remove it
    if (phoneNumber.startsWith(indicationWithoutPlus)) {
      return phoneNumber.substring(indicationWithoutPlus.length);
    }

    // Return as-is if no indication found
    return phoneNumber;
  };

  // Phone management handlers
  const handlePhoneSelect = (phone: UserPhone) => {
    setSelectedPhone(phone);
    setCurrentStep('withdrawHelp');
  };


  const handleEditPhone = async () => {
    if (!phoneToEdit || !newPhoneNumber.trim()) return;

    const formattedPhone = formatPhoneForApi(newPhoneNumber, selectedNetwork?.indication);

    const updatedPhone = await updateUserPhone(phoneToEdit.id, formattedPhone);
    if (updatedPhone) {
      setUserPhones(upsertUserPhoneInCache(updatedPhone) as UserPhone[]);
      setNewPhoneNumber('');
      setShowEditPhoneModal(false);
      setPhoneToEdit(null);
    } else {
      setError(t('Failed to update phone number'));
    }
  };

  const handleDeletePhone = async (phoneId: string) => {
    const success = await deleteUserPhone(phoneId);
    if (success) {
      setUserPhones(removeUserPhoneFromCache(phoneId) as UserPhone[]);
      if (selectedPhone?.id === phoneId) {
        setSelectedPhone(null);
      }
    } else {
      setError(t('Failed to delete phone number'));
    }
  };

  const handlePlatformSelect = (platform: App) => {
    const token = localStorage.getItem('accessToken');
    if (!token) {
      window.location.href = '/login';
      return;
    }
    setSelectedPlatform(platform);
    setDynamicMaxWithdrawal(null);
    setNetworkBalanceMessage('');
    setCurrentStep('manageBetId');
  };

  const fetchNetworkBalanceLimit = async (network: Network) => {
    const token = localStorage.getItem('accessToken');
    if (!token) return;
    const platformMax = parseFloat(
      String(selectedPlatform?.max_win || selectedPlatform?.maximum_withdrawal || '1000000')
    );
    try {
      const response = await api.get(
        `/blaffa/flashpay/devices/${encodeURIComponent(network.id)}/balance/`,
        {
          headers: { Authorization: `Bearer ${token}` },
          params: {
            network_id: network.id,
            default_amount: platformMax,
          },
        }
      );
      const returnedBalance = Number(response.data?.amount ?? platformMax);
      const safeBalance = Number.isFinite(returnedBalance) ? returnedBalance : platformMax;
      setDynamicMaxWithdrawal(safeBalance);
      if (safeBalance <= 900) {
        const networkLabel = network.public_name || network.name || 'ce réseau';
        setNetworkBalanceMessage(
          `Le solde disponible sur ${networkLabel} est de ${safeBalance}. Vous pouvez patienter le temps que nous rechargeons le réseau ou essayer le retrait avec un autre réseau.`
        );
      } else {
        setNetworkBalanceMessage('');
      }
    } catch (err) {
      console.error('Error fetching flashpay network balance:', err);
      setDynamicMaxWithdrawal(platformMax);
      setNetworkBalanceMessage('');
    }
  };

  const handleNetworkSelect = async (network: Network) => {
    setSelectedNetwork(network);
    await fetchNetworkBalanceLimit(network);

    // Filter phones from global cache for this network — no API call needed
    const phones = fetchUserPhones(network.id);
    setUserPhones(phones);

    setCurrentStep('selectPhone');
  };

  // Get current min and max withdrawal limits
  const getWithdrawalLimits = () => {
    const minVal = selectedPlatform?.minimun_with || selectedPlatform?.minimum_withdrawal || '100';
    const baseMax = parseFloat(String(selectedPlatform?.max_win || selectedPlatform?.maximum_withdrawal || '1000000'));
    const resolvedMax = dynamicMaxWithdrawal !== null ? Math.min(baseMax, dynamicMaxWithdrawal) : baseMax;
    const resolvedMin = Math.min(parseFloat(String(minVal)), resolvedMax);
    return {
      min: resolvedMin,
      max: resolvedMax
    };
  };

  const handleApiError = (error: unknown) => {
    if (typeof error === 'string') {
      setError(error);
    } else if (error && typeof error === 'object' && 'response' in error) {
      const response = (error as any).response;
      const { status, data } = response || {};
      if (status === 400 && data) {
        const errorMessages = [];
        if (data.amount) errorMessages.push(`Amount: ${Array.isArray(data.amount) ? data.amount[0] : data.amount}`);
        setError(errorMessages.length > 0 ? errorMessages.join('\n') : data.detail || 'Validation error');
      } else {
        setError(data?.detail || 'An error occurred');
      }
    } else {
      setError('An unexpected error occurred');
      if (checkConnectionError(error)) {
        setIsConnectionError(true);
      }
    }
  };

  
  const fetchLastTransaction = async (): Promise<Transaction | null> => {
    const token = localStorage.getItem('accessToken');
    if (!token) return null;

    try {
      const response = await api.get('/blaffa/last-transaction', {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (response.status === 200) {
        setLastTransaction(response.data);
        
        // Calculate time left if status is pending
        if (response.data.status === 'pending' && response.data.created_at) {
          const createdAt = new Date(response.data.created_at).getTime();
          const now = new Date().getTime();
          const fiveMinutesInMs = 5 * 60 * 1000;
          const elapsed = now - createdAt;
          const remaining = Math.max(0, Math.floor((fiveMinutesInMs - elapsed) / 1000));
          setTimeLeft(remaining);
          setPendingTxNotice(true);
        }
        
        return response.data;
      }
      return null;
    } catch (error) {
      console.error('Error fetching last transaction:', error);
      handleApiError(error);
      return null;
    }
  };

  const finalizeTransaction = async (tx?: Transaction): Promise<boolean> => {
    const token = localStorage.getItem('accessToken');
    const transactionToFinalize = tx || lastTransaction;
    if (!token || !transactionToFinalize) return false;

    setLoading(true);
    try {
      const response = await api.post('/blaffa/finalize-transaction-user', {
        reference: transactionToFinalize.reference,
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });

      const ok = response.status === 200 || response.status === 201;
      if (ok) {
        setPendingTxNotice(false);
        setTimeLeft(null);
        // Le paiement (numéro Wave à copier, lien, USSD) se fait sur la page détail
        const isWave = transactionToFinalize.network?.name?.toLowerCase() === 'wave';
        if (transactionToFinalize.ussd_code && !transactionToFinalize.transaction_link && !(isWave && transactionToFinalize.payment_phone)) {
          attemptDialerRedirect(transactionToFinalize.ussd_code);
        }
        router.push(`/transaction/detail?id=${transactionToFinalize.id}&pay=1`);
      }
      return ok;
    } catch (error) {
      console.error('Error finalizing transaction:', error);
      
      // Handle 404 error by removing last transaction
      if (error && typeof error === 'object' && 'response' in error) {
        const apiError = error as { response?: { status: number } };
        if (apiError.response?.status === 404) {
          setLastTransaction(null);
          setPendingTxNotice(false);
          setCurrentStep('selectId');
          return true; // Treat as success since we cleared the stale transaction
        }
      }
      
      handleApiError(error);
      return false;
    } finally {
      setLoading(false);
    }
  };

  const cancelTransaction = async (): Promise<boolean> => {
    const token = localStorage.getItem('accessToken');
    if (!token || !lastTransaction) return false;
    setLoading(true);
    try {
      const response = await api.post('/blaffa/cancel-transaction', {
        reference: lastTransaction.reference,
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });

      const ok = response.status === 200 || response.status === 201;
      if (ok) {
        setLastTransaction(null);
        setPendingTxNotice(false);
        setCurrentStep('selectId');
      }
      return ok;
    } catch (error) {
      console.error('Error cancelling transaction:', error);
      
      // Handle 404 error by removing last transaction
      if (error && typeof error === 'object' && 'response' in error) {
        const apiError = error as { response?: { status: number } };
        if (apiError.response?.status === 404) {
          setLastTransaction(null);
          setPendingTxNotice(false);
          setCurrentStep('selectId');
          return true; // Treat as success since we cleared the stale transaction
        }
      }
      
      handleApiError(error);
      return false;
    } finally {
      setLoading(false);
    }
  };

  const attemptDialerRedirect = (ussdCode: string): void => {
    try {
      const link = document.createElement('a');
      const encodedCode = ussdCode.replace(/#/g, '%23');
      link.href = `tel:${encodedCode}`;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      setTimeout(() => {
        document.body.removeChild(link);
      }, 100);
    } catch (error) {
      console.error('Error attempting dialer redirect:', error);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));

    // Clear validation error when user starts typing
    if (validationErrors[name as keyof typeof validationErrors]) {
      setValidationErrors(prev => ({
        ...prev,
        [name]: ''
      }));
    }
  };

  // Validation function for amount
  const validateAmount = (amount: string): string => {
    if (!amount || amount.trim() === '') {
      return 'Le montant est requis';
    }

    const numAmount = parseFloat(amount);
    if (isNaN(numAmount)) {
      return 'Veuillez saisir un montant valide';
    }

    if (numAmount <= 0) {
      return 'Le montant doit être supérieur à 0';
    }

    // Use API-provided limits from selected platform
    const { min: minAmount, max: maxAmount } = getWithdrawalLimits();

    if (numAmount < minAmount) {
      return `Le montant minimum est ${minAmount} FCFA`;
    }

    if (numAmount > maxAmount) {
      return `Le montant maximum est ${maxAmount} FCFA`;
    }

    return '';
  };

  // Validation function for withdrawal code
  const validateWithdrawalCode = (code: string): string => {
    if (!code || code.trim() === '') {
      return 'Le code de retrait est requis';
    }

    if (code.trim().length < 3) {
      return 'Le code de retrait doit contenir au moins 3 caractères';
    }

    return '';
  };

  // Validation function for phone number
  const validatePhoneNumber = (phone: string): string => {
    if (!phone || phone.trim() === '') {
      return 'Le numéro de téléphone est requis';
    }

    // Remove spaces and check if it's a valid phone number format
    const cleanPhone = phone.replace(/\s+/g, '');
    const phoneRegex = /^[0-9]{8,12}$/; // 8-12 digits

    if (!phoneRegex.test(cleanPhone)) {
      return 'Veuillez saisir un numéro de téléphone valide (8-12 chiffres)';
    }

    return '';
  };

  // Validate all form fields
  const validateForm = (): boolean => {
    // Validate that a phone number is selected
    if (!selectedPhone) {
      setError(t('Veuillez sélectionner un numéro de téléphone'));
      return false;
    }

    const errors = {
      amount: validateAmount(formData.amount),
      withdrawalCode: validateWithdrawalCode(formData.withdrawalCode),
      phoneNumber: '', // No longer need to validate phone input
    };

    setValidationErrors(errors);

    // Return true if no errors
    return !Object.values(errors).some(error => error !== '');
  };

  // Calculate fee and net amount
  const calculateFeeAndNetAmount = () => {
    const amount = parseFloat(formData.amount) || 0;
    if (!selectedNetwork?.with_fee || !selectedNetwork?.fee_percent) {
      return {
        originalAmount: amount,
        feeAmount: 0,
        netAmount: amount
      };
    }

    const feeAmount = (amount * selectedNetwork.fee_percent) / 100;
    const netAmount = amount - feeAmount;

    return {
      originalAmount: amount,
      feeAmount,
      netAmount
    };
  };

  const { originalAmount, feeAmount, netAmount } = calculateFeeAndNetAmount();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Validate form before submission
    if (!validateForm()) {
      return;
    }

    if (!selectedPlatform || !selectedNetwork || !selectedBetId) return;

    setLoading(true);
    try {
      const token = localStorage.getItem('accessToken');
      if (!token) throw new Error('Not authenticated');

      const countryCode = selectedNetwork.country_code?.toLowerCase() || 'ci'; // Default to 'ci' if not specified

      const response = await api.post(`/blaffa/transaction?country_code=${countryCode}`, {
        type_trans: 'withdrawal',
        withdriwal_code: formData.withdrawalCode,
        phone_number: selectedPhone ? stripPhoneIndication(selectedPhone.phone) : '',
        network_id: selectedNetwork.id,
        app_id: selectedPlatform.id,
        user_app_id: selectedBetId,
        source: 'web',
        amount: parseFloat(formData.amount), // Send original amount, not fee-deducted amount
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });

      const transaction = response.data;
      setLastTransaction(transaction);
      setPendingTxNotice(true);
      setTimeLeft(300); // 5 minutes
      setSuccess('Retrait initié avec succès !');

      // Redirect to detail page after a short delay
      setTimeout(() => {
        if (typeof window !== 'undefined') window.location.href = `/transaction/detail?id=${transaction.id}`;
      }, 3000);

      // Reset form
      setFormData({ withdrawalCode: '', phoneNumber: '', betid: '', amount: '' });
      setValidationErrors({ amount: '', withdrawalCode: '', phoneNumber: '' });
    } catch (err: unknown) {
      console.error('Withdrawal error:', err);
      if (err && typeof err === 'object' && 'response' in err) {
        const errorResponse = err as { response: { status: number; data: Record<string, unknown> } };
        const { status, data } = errorResponse.response;

        if (status === 400 && data) {
          const errorMessages: string[] = [];

          // Handle field-specific errors
          if (data.withdrawal_code) {
            errorMessages.push(`withdrawal_code: ${Array.isArray(data.withdrawal_code) ? data.withdrawal_code[0] : data.withdrawal_code}`);
          }
          if (data.phone_number) {
            errorMessages.push(`Phone: ${Array.isArray(data.phone_number) ? data.phone_number[0] : data.phone_number}`);
          }
          if (data.network_id) {
            errorMessages.push(`Network: ${Array.isArray(data.network_id) ? data.network_id[0] : data.network_id}`);
          }
          if (data.user_app_id) {
            errorMessages.push(`Bet ID: ${Array.isArray(data.user_app_id) ? data.user_app_id[0] : data.user_app_id}`);
          }

          // Add any non-field errors
          if (data.detail) {
            errorMessages.push(data.detail as string);
          }

          setError(errorMessages.join('\n') || 'Validation error');
        } else if (status === 401) {
          setError('Your session has expired. Please log in again.');
          // Optionally redirect to login
          // window.location.href = '/auth';
        } else if (status === 403) {
          setError('You do not have permission to perform this action.');
        } else if (status === 404) {
          setError('The requested resource was not found.');
        } else if (status === 429) {
          setError('Too many requests. Please wait a moment and try again.');
        } else if (status >= 500) {
          setError('Server error. Please try again later.');
        } else {
          setError(data?.detail as string || 'An error occurred. Please try again.');
        }
      } else if (err && typeof err === 'object' && 'request' in err) {
        // The request was made but no response was received
        setError('Network error. Please check your connection and try again.');
      } else {
        // Something happened in setting up the request
        const errorMessage = err instanceof Error ? err.message : 'An unknown error occurred';
        setError('An error occurred while setting up the request: ' + errorMessage);
      }
    } finally {
      setLoading(false);
    }
  };

  const renderStep = () => {
    switch (currentStep) {
      case 'selectId':
        return (
          <div>
            <StepTitle title="Choisissez votre plateforme" hint="Le compte de pari d'où retirer." />
            <div className="grid grid-cols-2 gap-3">
              {platforms.map((platform, i) => (
                <ChoiceTile
                  key={platform.id}
                  index={i}
                  selected={selectedPlatform?.id === platform.id}
                  onClick={() => handlePlatformSelect(platform)}
                  image={platform.image}
                  label={platform.public_name || platform.name}
                />
              ))}
            </div>
            {platforms.length === 0 && !loading && (
              <Card><EmptyState icon={<Gamepad2 className="h-7 w-7" />} title={t("Aucune plateforme disponible")} /></Card>
            )}
          </div>
        );

      case 'manageBetId': {
        const platformBetIds = filterIdsForPlatform(savedAppIds, selectedPlatform?.id);
        const handleDeleteBetId = async (id: string) => {
          const token = localStorage.getItem('accessToken');
          if (!token) return;
          try {
            await api.delete(`/blaffa/id_link/${id}`, {
              headers: { Authorization: `Bearer ${token}` }
            });
            setSavedAppIds(removeSavedIdFromCache(id) as IdLink[]);
          } catch {
            setError(t("Erreur lors de la suppression de l'ID"));
          }
        };
        return (
          <div className="space-y-4">
            <StepTitle title="Votre ID de joueur" hint={<>Compte {selectedPlatform?.public_name || selectedPlatform?.name} à débiter.</>} />
            {platformBetIds.length > 0 && (
              <Card className="overflow-hidden divide-y divide-[var(--soft-line)]">
                {platformBetIds.map((id, i) => (
                  <OptionRow
                    key={id.id}
                    index={i}
                    leading={<LogoBox src={selectedPlatform?.image} size={40} />}
                    title={<span className="font-mono tracking-wide">{id.link}</span>}
                    subtitle={selectedPlatform?.public_name || selectedPlatform?.name}
                    onClick={() => { setSelectedBetId(id.link); setCurrentStep('selectNetwork'); }}
                    trailing={
                      <IconButton label="Supprimer" tone="bad" onClick={(e) => { e.stopPropagation(); handleDeleteBetId(id.id); }}>
                        <Trash2 className="h-[18px] w-[18px]" />
                      </IconButton>
                    }
                  />
                ))}
              </Card>
            )}
            <AddButton
              onClick={() => {
                const platformName = selectedPlatform?.public_name || selectedPlatform?.name || '';
                const platformId = selectedPlatform?.id || '';
                router.push(`/bet_id/?origin=withdraw&platform=${encodeURIComponent(platformName)}&platform_id=${platformId}`);
              }}
            >
              Ajouter un nouvel ID
            </AddButton>
          </div>
        );
      }

      case 'selectNetwork':
        return (
          <div>
            <StepTitle title="Où recevoir l'argent ?" hint="Le réseau Mobile Money qui recevra vos gains." />
            <Card className="overflow-hidden divide-y divide-[var(--soft-line)]">
              {networks.map((network, i) => (
                <OptionRow
                  key={network.id}
                  index={i}
                  selected={selectedNetwork?.id === network.id}
                  leading={<LogoBox src={network.image} size={44} fallback={<Phone className="h-5 w-5 text-[var(--ink-3)]" />} />}
                  title={network.public_name || network.name}
                  onClick={() => handleNetworkSelect(network)}
                />
              ))}
            </Card>
          </div>
        );

      case 'selectPhone':
        return (
          <div className="space-y-4">
            <StepTitle title="Numéro de réception" hint={<>Le numéro {selectedNetwork?.public_name || selectedNetwork?.name} qui recevra l&apos;argent.</>} />
            {phoneLoading ? (
              <Card className="overflow-hidden"><TransactionRowSkeleton count={2} /></Card>
            ) : (
              <>
                {filterPhonesForNetwork(userPhones, selectedNetwork?.id).length > 0 && (
                  <Card className="overflow-hidden divide-y divide-[var(--soft-line)]">
                    {filterPhonesForNetwork(userPhones, selectedNetwork?.id).map((phone, i) => (
                      <OptionRow
                        key={phone.id}
                        index={i}
                        leading={<IconTile tone="info" size={40}><Phone className="h-[18px] w-[18px]" /></IconTile>}
                        title={<span className="tabular-nums">{formatPhoneWithCountryCode(phone.phone)}</span>}
                        subtitle={selectedNetwork?.public_name || selectedNetwork?.name}
                        onClick={() => handlePhoneSelect(phone)}
                        trailing={
                          <IconButton label="Supprimer" tone="bad" onClick={(e) => { e.stopPropagation(); handleDeletePhone(phone.id); }}>
                            <Trash2 className="h-[18px] w-[18px]" />
                          </IconButton>
                        }
                      />
                    ))}
                  </Card>
                )}
                <AddButton onClick={() => setCurrentStep('addPhone')}>Ajouter un numéro</AddButton>
              </>
            )}
          </div>
        );

      case 'addPhone':
        return (
          <div className="space-y-5">
            <StepTitle title="Nouveau numéro" hint={<>Numéro {selectedNetwork?.public_name || selectedNetwork?.name} à enregistrer.</>} />
            <div>
              <FieldLabel>Numéro de téléphone</FieldLabel>
              <div className="flex gap-2">
                <div className="flex h-[54px] shrink-0 items-center gap-1.5 rounded-2xl border border-[var(--soft-line)] bg-[var(--soft-muted)] px-3 text-[15px] font-medium text-[var(--ink-2)]">
                  <span className="text-lg">{getCountryFlag(selectedNetwork?.indication)}</span>
                  {selectedNetwork?.indication ? `+${String(selectedNetwork.indication).replace('+', '')}` : ''}
                </div>
                <TextField
                  type="tel"
                  inputMode="tel"
                  autoFocus
                  value={newPhoneNumber}
                  onChange={(e) => setNewPhoneNumber(e.target.value)}
                  placeholder="Ex : 07 07 07 07 07"
                  invalid={!!error}
                />
              </div>
              {error && <p className="mt-2 px-1 text-[13px] text-[var(--bad)]">{error}</p>}
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <PrimaryButton variant="outline" onClick={() => setCurrentStep('selectPhone')}>Annuler</PrimaryButton>
              <PrimaryButton
                loading={loading}
                disabled={!newPhoneNumber}
                onClick={async () => {
                  const ok = await handleAddPhone();
                  if (ok) setCurrentStep('selectPhone');
                }}
              >
                Enregistrer
              </PrimaryButton>
            </div>
          </div>
        );

      case 'withdrawHelp':
        return (
          <div className="space-y-5">
            <div className="pt-2 text-center">
              <IconTile tone="info" size={60} className="mx-auto rounded-[20px] animate-soft-float"><KeyRound className="h-7 w-7" /></IconTile>
              <h2 className="mt-4 text-[22px] font-semibold tracking-tight">Code de retrait</h2>
              <p className="mx-auto mt-1.5 max-w-[290px] text-[14px] text-[var(--ink-2)]">
                Générez d&apos;abord un code de retrait sur {selectedPlatform?.public_name || selectedPlatform?.name}. Nos tutoriels vous montrent comment.
              </p>
            </div>

            {selectedPlatform && (selectedPlatform.city || selectedPlatform.street) && (
              <Card className="divide-y divide-[var(--soft-line)] px-4">
                {selectedPlatform.city && <SummaryRow label="Ville">{selectedPlatform.city}</SummaryRow>}
                {selectedPlatform.street && <SummaryRow label="Rue">{selectedPlatform.street}</SummaryRow>}
              </Card>
            )}

            {(selectedPlatform?.withdrawal_link || selectedPlatform?.why_withdrawal_fail) && (
              <Card className="overflow-hidden divide-y divide-[var(--soft-line)]">
                {selectedPlatform?.withdrawal_link && (
                  <OptionRow
                    leading={<IconTile tone="bad" size={44}><PlayCircle className="h-5 w-5" /></IconTile>}
                    title={<>Obtenir un code sur {selectedPlatform?.public_name || selectedPlatform?.name}</>}
                    subtitle="Tutoriel vidéo"
                    onClick={() => window.open(selectedPlatform.withdrawal_link, '_blank')}
                  />
                )}
                {selectedPlatform?.why_withdrawal_fail && (
                  <OptionRow
                    leading={<IconTile tone="warn" size={44}><PlayCircle className="h-5 w-5" /></IconTile>}
                    title="Pourquoi mon retrait a échoué ?"
                    subtitle="Tutoriel vidéo"
                    onClick={() => window.open(selectedPlatform.why_withdrawal_fail, '_blank')}
                  />
                )}
              </Card>
            )}

            <PrimaryButton onClick={() => setCurrentStep('enterDetails')}>J&apos;ai déjà un code de retrait</PrimaryButton>
          </div>
        );

      case 'enterDetails': {
        const limits = getWithdrawalLimits();
        const amountNum = parseFloat(formData.amount);
        const invalid = !!formData.amount && (amountNum < limits.min || amountNum > limits.max);
        return (
          <form onSubmit={handleSubmit} className="space-y-5">
            <StepTitle title="Détails du retrait" />

            <div>
              <FieldLabel>Code de retrait</FieldLabel>
              <TextField
                type="text"
                name="withdrawalCode"
                value={formData.withdrawalCode}
                onChange={handleInputChange}
                placeholder="A1B2C3"
                className="font-mono tracking-widest"
                invalid={!!validationErrors.withdrawalCode}
                required
              />
              {validationErrors.withdrawalCode && <p className="mt-2 px-1 text-[13px] text-[var(--bad)]">{validationErrors.withdrawalCode}</p>}
            </div>

            <AmountField
              value={formData.amount}
              onChange={handleInputChange}
              min={limits.min}
              max={limits.max}
              invalid={invalid}
            />
            {validationErrors.amount && <p className="px-1 text-[13px] text-[var(--bad)]">{validationErrors.amount}</p>}

            {networkBalanceMessage && (
              <Notice tone="warn" icon={<AlertTriangle className="h-4 w-4" />}>{networkBalanceMessage}</Notice>
            )}

            <Card className="overflow-hidden divide-y divide-[var(--soft-line)]">
              <OptionRow
                leading={<LogoBox src={selectedNetwork?.image} size={40} />}
                title={<span className="tabular-nums">{selectedPhone ? formatPhoneWithCountryCode(selectedPhone.phone) : '—'}</span>}
                subtitle={`Reçu sur ${selectedNetwork?.public_name || selectedNetwork?.name || ''}`}
                onClick={() => setCurrentStep('selectPhone')}
                trailing={<span className="text-[13px] font-semibold text-[var(--info)]">Changer</span>}
              />
              <OptionRow
                leading={<LogoBox src={selectedPlatform?.image} size={40} />}
                title={<span className="font-mono tracking-wide">{selectedBetId}</span>}
                subtitle={`Compte ${selectedPlatform?.public_name || selectedPlatform?.name || ''}`}
                onClick={() => setCurrentStep('manageBetId')}
                trailing={<span className="text-[13px] font-semibold text-[var(--info)]">Changer</span>}
              />
            </Card>

            {selectedPlatform && (selectedPlatform.city || selectedPlatform.street) && (
              <div className="flex flex-wrap gap-2">
                {selectedPlatform.city && <span className="rounded-full bg-[var(--info-tint)] px-3 py-1 text-[12.5px] font-medium text-[var(--info)]">Ville : {selectedPlatform.city}</span>}
                {selectedPlatform.street && <span className="rounded-full bg-[var(--info-tint)] px-3 py-1 text-[12.5px] font-medium text-[var(--info)]">Rue : {selectedPlatform.street}</span>}
              </div>
            )}

            {selectedNetwork?.name?.toLowerCase() === 'wave' && (
              <Notice tone="info" icon={<Info className="h-4 w-4" />}>Blaffa prend en charge uniquement 0,5 % des frais de retrait Wave.</Notice>
            )}

            <PrimaryButton type="submit" loading={loading} disabled={!formData.amount || !selectedPhone || invalid}>
              {loading ? 'Traitement…' : 'Retirer'}
            </PrimaryButton>
          </form>
        );
      }
    }
  };

  // Helper to get country flag based on indication
  const getCountryFlag = (indication?: string) => {
    if (!indication) return '🇧🇫'; // Default
    const cleanIndication = indication.replace('+', '');
    switch (cleanIndication) {
      case '226': return '🇧🇫'; // Burkina Faso
      case '225': return '🇨🇮'; // Cote d'Ivoire
      case '223': return '🇲🇱'; // Mali
      case '221': return '🇸🇳'; // Senegal
      case '228': return '🇹🇬'; // Togo
      case '229': return '🇧🇯'; // Benin
      case '237': return '🇨🇲'; // Cameroon
      case '224': return '🇬🇳'; // Guinea
      case '241': return '🇬🇦'; // Gabon
      case '242': return '🇨🇬'; // Congo
      case '243': return '🇨🇩'; // DRC
      case '227': return '🇳🇪'; // Niger
      case '233': return '🇬🇭'; // Ghana
      case '234': return '🇳🇬'; // Nigeria
      default: return '🌍';
    }
  };



  // Get current step title
  const getCurrentStepTitle = () => {
    switch (currentStep) {
      case 'selectId':
        return "Retrait";
      case 'manageBetId':
        return "Retrait - ID Utilisateur";
      case 'selectNetwork':
        return "Retrait - Réseau";
      case 'selectPhone':
        return "Retrait - Numéro de télé...";
      case 'enterDetails':
        return "Informations de retrait";
      case 'withdrawHelp':
        return "Aide Retrait";
      default:
        return "Retrait";
    }
  };

  const stepIndex: Record<string, number> = { selectId: 1, manageBetId: 2, selectNetwork: 3, selectPhone: 4, addPhone: 4, withdrawHelp: 5, enterDetails: 6 };
  const stepLabel: Record<string, string> = {
    selectId: 'Plateforme', manageBetId: 'ID joueur', selectNetwork: 'Réception', selectPhone: 'Numéro', addPhone: 'Numéro', withdrawHelp: 'Code de retrait', enterDetails: 'Montant',
  };
  const goBack = () => {
    if (currentStep === 'selectId') router.back();
    else if (currentStep === 'manageBetId') setCurrentStep('selectId');
    else if (currentStep === 'selectNetwork') setCurrentStep('manageBetId');
    else if (currentStep === 'selectPhone') setCurrentStep('selectNetwork');
    else if (currentStep === 'addPhone') setCurrentStep('selectPhone');
    else if (currentStep === 'withdrawHelp') setCurrentStep('selectPhone');
    else if (currentStep === 'enterDetails') setCurrentStep('withdrawHelp');
  };

  return (
    <Screen>
      <PageHeader title="Retrait" onBack={goBack} />
      <FlowProgress step={stepIndex[currentStep] || 1} total={6} label={stepLabel[currentStep]} />

      <div className="px-5 pb-28 pt-2">
        {pendingTxNotice && (
          <Notice tone="warn" icon={<AlertTriangle className="h-4 w-4" />} className="mb-4">
            Votre dernière transaction attend d&apos;être finalisée. Finalisez-la ou annulez-la avant d&apos;en créer une nouvelle.
          </Notice>
        )}
        {error && currentStep !== 'addPhone' && (
          <Notice tone="bad" icon={<XCircle className="h-4 w-4" />} className="mb-4">{error}</Notice>
        )}
        {success && (
          <Notice tone="ok" icon={<CheckCircle className="h-4 w-4" />} className="mb-4">{success}</Notice>
        )}

        {isConnectionError ? (
          <ConnectionError onRetry={fetchData} />
        ) : loading && !success && !error && currentStep === 'selectId' && platforms.length === 0 ? (
          <div className="grid grid-cols-2 gap-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-[136px] rounded-[22px] skeleton-shimmer" style={{ ['--shimmer-delay' as any]: `${i * 0.1}s` }} />
            ))}
          </div>
        ) : (
          <div key={currentStep} className="animate-in fade-in slide-in-from-right-4 duration-300">
            {renderStep()}
          </div>
        )}
      </div>

      {/* Lien de retrait */}
      <Sheet open={!!(showTransactionModal && transactionLink)} onClose={() => setShowTransactionModal(false)}>
        <IconTile tone="info" size={56} className="mx-auto rounded-2xl animate-soft-pop"><ExternalLink className="h-7 w-7" /></IconTile>
        <h3 className="mt-4 text-center text-[20px] font-semibold">Lien de retrait</h3>
        <Notice tone="warn" icon={<AlertTriangle className="h-4 w-4" />} className="mt-4">
          Vérifiez bien le numéro <b>{selectedPhone?.phone}</b>. En cas d&apos;erreur, contactez immédiatement le support Blaffa.
        </Notice>
        <div className="mt-5 space-y-2">
          <a
            href={transactionLink || '#'}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              setShowTransactionModal(false);
              setTimeout(() => {
                if (typeof window !== 'undefined' && lastTransaction) window.location.href = `/transaction/detail?id=${lastTransaction.id}`;
              }, 100);
            }}
            className="soft-press flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1f4e9c] text-[15px] font-semibold text-white shadow-[0_8px_20px_-8px_rgba(31,78,156,0.55)]"
          >
            Ouvrir le lien <ArrowRight className="h-4 w-4" />
          </a>
          <PrimaryButton
            variant="ghost"
            onClick={() => {
              setShowTransactionModal(false);
              if (typeof window !== 'undefined' && lastTransaction) window.location.href = `/transaction/detail?id=${lastTransaction.id}`;
            }}
          >
            Voir la transaction
          </PrimaryButton>
        </div>
      </Sheet>

      {/* Paiement Wave (numéro marchand) */}
      <Sheet open={!!(showWaveModal && lastTransaction)} onClose={() => setShowWaveModal(false)}>
        {lastTransaction && (
          <>
            <IconTile tone="info" size={56} className="mx-auto rounded-2xl animate-soft-pop"><Smartphone className="h-7 w-7" /></IconTile>
            <h3 className="mt-4 text-center text-[20px] font-semibold">Paiement {lastTransaction.network?.public_name || 'Wave'}</h3>
            <p className="mt-1 text-center text-[14px] text-[var(--ink-2)]">Envoyez le montant exact à ce numéro.</p>
            <Card className="mt-5 divide-y divide-[var(--soft-line)] px-4">
              <SummaryRow label="Numéro marchand"><span className="font-mono text-[17px] tracking-wider">{lastTransaction.payment_phone}</span></SummaryRow>
              <SummaryRow label="Montant à envoyer">{formatXof(lastTransaction.amount)}</SummaryRow>
            </Card>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <PrimaryButton variant="outline" onClick={() => setShowWaveModal(false)}>Fermer</PrimaryButton>
              <PrimaryButton
                icon={<Copy className="h-4 w-4" />}
                onClick={() => {
                  if (lastTransaction.payment_phone) navigator.clipboard.writeText(lastTransaction.payment_phone);
                  setShowWaveModal(false);
                  setTimeout(() => {
                    if (typeof window !== 'undefined') window.location.href = `/transaction/detail?id=${lastTransaction.id}`;
                  }, 100);
                }}
              >
                Copier
              </PrimaryButton>
            </div>
          </>
        )}
      </Sheet>

      {/* Modifier un numéro */}
      <Sheet
        open={!!(showEditPhoneModal && phoneToEdit)}
        onClose={() => { setShowEditPhoneModal(false); setPhoneToEdit(null); setNewPhoneNumber(''); }}
      >
        <h3 className="text-[19px] font-semibold">{t("Modifier le numéro de téléphone")}</h3>
        <div className="mt-4">
          <FieldLabel>{t("Numéro de téléphone")}</FieldLabel>
          <TextField type="tel" value={newPhoneNumber} onChange={(e) => setNewPhoneNumber(e.target.value)} placeholder="ex: 771234567" />
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <PrimaryButton variant="outline" onClick={() => { setShowEditPhoneModal(false); setPhoneToEdit(null); setNewPhoneNumber(''); }}>{t("Annuler")}</PrimaryButton>
          <PrimaryButton onClick={handleEditPhone} disabled={!newPhoneNumber.trim()}>{t("Modifier")}</PrimaryButton>
        </div>
      </Sheet>
    </Screen>
  );
}
