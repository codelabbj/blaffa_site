'use client';
import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
//import Head from 'next/head';
//import axios from 'axios';
import { useTranslation } from 'react-i18next';
//import styles from '../styles/Deposits.module.css';
//import { ClipboardIcon } from 'lucide-react'; // Make sure to install this package
//import { Transaction } from 'mongodb';
//import DashboardHeader from '@/components/DashboardHeader';
import { useTheme } from '@/components/ThemeProvider';

import { Check, CheckCircle, Phone, XCircle, Copy, Clock, Smartphone, Trash2, Gamepad2, Gift, Info, Hash, AlertTriangle, ShieldCheck, ArrowDownLeft, ArrowRight, Zap } from 'lucide-react';
import {
  AddButton, AmountField, Card, ChoiceTile, EmptyState, FieldLabel, FlowProgress, IconButton, IconTile, LogoBox, Notice,
  OptionRow, PageHeader, PrimaryButton, Screen, Sheet, StatusPill, StepTitle, SummaryRow, TextField, TransactionRowSkeleton,
  amountPresets, formatXof,
} from '@/components/ui/kit';
import api from '@/lib/axios';
import DashboardHeader from '@/components/DashboardHeader';
import { getCache, setCache, CACHE_KEYS } from '@/lib/cache';
import {
  filterDepositPlatforms,
  filterPhonesForNetwork,
  filterIdsForPlatform,
  bootstrapTransactionEssentials,
  upsertUserPhoneInCache,
  removeUserPhoneFromCache,
  appendSavedIdToCache,
  removeSavedIdFromCache,
} from '@/lib/transaction-data';
import ConnectionError from '@/components/ConnectionError';
import { formatPhoneForApi, formatPhoneForDisplay } from '@/lib/phone-format';
// import { CopyIcon } from 'lucide-react';


//import { Transaction } from 'mongodb';

interface Network {
  id: string;
  name: string;
  public_name: string;
  country_code: string;
  indication?: string;
  placeholder?: string;
  image?: string;
  otp_required?: boolean;
  message_init?: string;
  deposit_api?: string;
  deposit_message?: string;
  tape_code?: string;
  payment_by_link?: boolean;
}

interface App {
  id: string;
  name: string;
  image: string;
  is_active: boolean;
  hash: string;
  cashdeskid: string;
  cashierpass: string;
  order: string | null;
  city: string;
  street: string;
  deposit_tuto_content: string;
  deposit_link: string;
  withdrawal_tuto_content: string;
  withdrawal_link: string;
  public_name: string;
  minimun_deposit?: string;
  max_deposit?: string;
  minimum_deposit?: number;
  maximum_deposit?: number;
  deposit_message?: string;
  deposit_bonus_percent?: number;
  enable?: boolean;
  active_for_deposit?: boolean;
  active_for_with?: boolean;
}


// Updated IdLink interface to match the structure from profile/page.tsx
interface IdLink {
  id: string;
  user: string;
  link: string; // This is the saved bet ID
  app_name: App; // This should be the full App object
}



interface UserPhone {
  id: string;
  phone: string;
  network: number;
  network_name?: string;
  is_default?: boolean;
}

interface Transaction {
  id: string;
  amount: number;
  type_trans: string;
  status: string;
  reference: string;
  created_at: string;
  network?: Network;
  app?: App;
  phone_number?: string;
  user_app_id?: string;
  error_message?: string;
  ussd_code?: string;
  transaction_link?: string;
  payment_phone?: string;
}

interface TransactionDetail {
  transaction: Transaction;
}

// interface ApiError extends Error {
//   response?: {
//     status: number;
//     data: {
//       [key: string]: string | string[] | undefined;
//       detail?: string;
//     };
//   };
// }

// interface ErrorResponse {

//   data?: {
//     [key: string]: string[] | string | undefined;
//     detail?: string;
//     message?: string;
//   };
//   status?: number;
// }
function isAxiosError(error: unknown): error is { response?: { status: number; data: any } } {
  return typeof error === 'object' && error !== null && 'response' in error;
}


interface ApiErrorResponse {
  status: number;
  data: {
    [key: string]: any;
    detail?: string;
    message?: string;
  };
}

interface ApiError extends Error {
  response?: ApiErrorResponse;
}

export default function Deposits() {
  const router = useRouter();
  const { t } = useTranslation();
  const [currentStep, setCurrentStep] = useState<'selectId' | 'selectNetwork' | 'selectPhone' | 'manageBetId' | 'enterDetails' | 'addPhone' | 'summary'>('selectId');
  const [selectedPlatform, setSelectedPlatform] = useState<App | null>(null);
  const [platforms, setPlatforms] = useState<App[]>(() =>
    filterDepositPlatforms<App>(getCache<App[]>(CACHE_KEYS.DEPOSIT_PLATFORMS) || [])
  );
  const [selectedNetwork, setSelectedNetwork] = useState<{ id: string; name: string; public_name?: string; country_code?: string; indication?: string; placeholder?: string; image?: string, otp_required?: boolean, tape_code?: string, deposit_api?: string, deposit_message?: string, payment_by_link?: boolean } | null>(null);
  const [formData, setFormData] = useState({
    amount: '',
    phoneNumber: '',
    betid: '',
    otp_code: '',// Add OTP field to form state
  });

  const [validationErrors, setValidationErrors] = useState({
    amount: '',
    phoneNumber: '',
    otp_code: '',
  });

  const [networks, setNetworks] = useState<any[]>(() => {
    const cachedDepositNetworks = getCache<any[]>(CACHE_KEYS.DEPOSIT_NETWORKS) || [];
    console.log('🏦 [Deposit Page] Initial Networks from Cache:', cachedDepositNetworks);
    return cachedDepositNetworks;
  });
  const [savedAppIds, setSavedAppIds] = useState<IdLink[]>(() => getCache<IdLink[]>(CACHE_KEYS.SAVED_IDS) || []); // Used in manageBetId and other steps
  const [loading, setLoading] = useState(() => {
    const cachedPlatforms = getCache(CACHE_KEYS.DEPOSIT_PLATFORMS);
    const cachedNetworks = getCache(CACHE_KEYS.DEPOSIT_NETWORKS);
    return !(cachedPlatforms || cachedNetworks);
  });
  const [error, setError] = useState('');
  const [isConnectionError, setIsConnectionError] = useState(false);
  const [success, setSuccess] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedTransaction, setSelectedTransaction] = useState<TransactionDetail | null>(null);
  const [transactionLink, setTransactionLink] = useState<string | null>(null);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showWaveModal, setShowWaveModal] = useState(false);
  const { theme } = useTheme();

  const [selectedBetId, setSelectedBetId] = useState<string | null>(null);

  // Phone number management state
  const [userPhones, setUserPhones] = useState<UserPhone[]>(() => getCache<UserPhone[]>(CACHE_KEYS.USER_PHONES) || []);
  const [selectedPhone, setSelectedPhone] = useState<UserPhone | null>(null);
  const [phoneLoading, setPhoneLoading] = useState(false);
  // const [showAddPhoneModal, setShowAddPhoneModal] = useState(false); // Removed
  const [showEditPhoneModal, setShowEditPhoneModal] = useState(false);
  const [phoneToEdit, setPhoneToEdit] = useState<UserPhone | null>(null);
  const [newPhoneNumber, setNewPhoneNumber] = useState('');

  const [lastTransaction, setLastTransaction] = useState<Transaction | null>(null);
  const [ussdCopied, setUssdCopied] = useState(false);
  const [pendingTxNotice, setPendingTxNotice] = useState(false);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);




  // Auto-hide error messages after 20 seconds
  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => {
        setError('');
      }, 20000); // 20 seconds

      return () => clearTimeout(timer);
    }
  }, [error]);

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

  // Fetch networks and saved app IDs on component mount
  const fetchData = async () => {
    const token = localStorage.getItem('accessToken');
    setError('');
    setIsConnectionError(false);

    // Check cache for settings
    const cachedSettings = getCache<any>(CACHE_KEYS.SETTINGS);
    if (cachedSettings && Object.prototype.hasOwnProperty.call(cachedSettings, 'deposit_enable')) {
      if (!cachedSettings.deposit_enable) {
        router.push('/dashboard');
        return;
      }
    }

    // Check cache for networks and IDs
    const cachedDepositNetworks = getCache<any[]>(CACHE_KEYS.DEPOSIT_NETWORKS) || [];
    console.log('🏦 [Deposit Page] fetchData - Networks from Cache:', cachedDepositNetworks);
    if (cachedDepositNetworks.length > 0) setNetworks(cachedDepositNetworks);

    const cachedIds = getCache<IdLink[]>(CACHE_KEYS.SAVED_IDS);
    if (cachedIds) setSavedAppIds(cachedIds);

    const cachedPlatforms = getCache<App[]>(CACHE_KEYS.DEPOSIT_PLATFORMS);
    if (cachedPlatforms) setPlatforms(filterDepositPlatforms<App>(cachedPlatforms));

    if (cachedSettings && cachedDepositNetworks.length > 0 && cachedIds && cachedPlatforms) {
      setLoading(false);
    }

    // Exception: Always fetch fresh settings to ensure feature is enabled
    try {
      const settingsRes = await api.get('/blaffa/v2/setting/');
      const settings = Array.isArray(settingsRes.data) ? settingsRes.data[0] : settingsRes.data;
      if (settings) {
        setCache(CACHE_KEYS.SETTINGS, settings);
        if (Object.prototype.hasOwnProperty.call(settings, 'deposit_enable') && !settings.deposit_enable) {
          router.push('/dashboard');
          return;
        }
      }
    } catch (e) {
      console.error('Error checking settings:', e);
      if (!isAxiosError(e) || !e.response) {
        if (cachedDepositNetworks.length === 0) setIsConnectionError(true);
      }
    }

    // Exception: Always fetch fresh last transaction
    try {
      if (token) {
        const lastTx = await fetchLastTransaction();
        if (lastTx?.status === 'pending') {
          setCurrentStep('summary');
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
    const cachedNetworks = getCache(CACHE_KEYS.DEPOSIT_NETWORKS);
    const cachedPhones = getCache(CACHE_KEYS.USER_PHONES);
    const cachedIds = getCache(CACHE_KEYS.SAVED_IDS);
    if (!cachedNetworks || !cachedPhones || !cachedIds) {
      bootstrapTransactionEssentials().then(() => fetchData());
    }
  }, []);

  const handlePlatformSelect = (platform: App) => {
    const token = localStorage.getItem('accessToken');
    if (!token) {
      window.location.href = '/login';
      return;
    }
    setSelectedPlatform(platform);
    setCurrentStep('manageBetId');
  };

  // Get user phones for a specific network from cache/state
  const fetchUserPhones = (networkId: string): UserPhone[] =>
    filterPhonesForNetwork(userPhones, networkId);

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

  const handleNetworkSelect = (network: { id: string; name: string; public_name?: string; country_code?: string; indication?: string; placeholder?: string; image?: string, otp_required?: boolean, tape_code?: string, deposit_api?: string, payment_by_link?: boolean }) => {
    setSelectedNetwork(network);
    setCurrentStep('selectPhone');
  };

  // Save new bet ID
  const saveBetId = async (betId: string) => {
    if (!selectedPlatform || !betId) return;

    const token = localStorage.getItem('accessToken');
    if (!token) return;

    try {
      const response = await api.post(
        '/blaffa/id_link',
        { app_name_id: selectedPlatform.id, link: betId },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      if (response.status === 201 || response.status === 200) {
        const newIdLink = response.data;
        setSavedAppIds(appendSavedIdToCache(newIdLink) as IdLink[]);
      }
    } catch (error) {
      console.error('Error saving bet ID:', error);
    }
  };

  // Phone management handlers
  const handlePhoneSelect = (phone: UserPhone) => {
    setSelectedPhone(phone);
    setCurrentStep('enterDetails');
  };

  const handleAddPhone = async () => {
    if (!selectedNetwork || !newPhoneNumber.trim()) return;

    // Validate phone number length
    if (newPhoneNumber.length > 10) {
      setError(`Numéro de téléphone invalide. Le numéro ne doit pas dépasser 10 chiffres. Exemple: ${selectedNetwork.placeholder || '771234567'}`);
      return;
    }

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

  // Get current min and max deposit limits
  const getDepositLimits = () => {
    const minVal = selectedPlatform?.minimun_deposit || selectedPlatform?.minimum_deposit || '100';
    const maxVal = selectedPlatform?.max_deposit || selectedPlatform?.maximum_deposit || '1000000';
    return {
      min: parseFloat(String(minVal)),
      max: parseFloat(String(maxVal))
    };
  };

  const getNetworkMinAmount = (): number => {
    return getDepositLimits().min;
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

    // Network-specific minimum amounts
    let minAmount: number;
    if (selectedNetwork?.name?.toLowerCase() === 'moov') {
      minAmount = 505; // Moov minimum is 505 FCFA
    } else if (selectedNetwork?.name?.toLowerCase() === 'orange') {
      minAmount = 100; // Orange minimum is 100 FCFA
    } else {
      // Use platform-level minimum for other networks
      minAmount = selectedPlatform?.minimum_deposit || parseFloat(selectedPlatform?.minimun_deposit || '100');
    }

    const maxAmount = selectedPlatform?.maximum_deposit || parseFloat(selectedPlatform?.max_deposit || '1000000');

    if (numAmount < minAmount) {
      return `Le montant minimum est ${minAmount} FCFA`;
    }

    if (numAmount > maxAmount) {
      return `Le montant maximum est ${maxAmount} FCFA`;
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

  // Validation function for OTP code
  const validateOtpCode = (otp: string): string => {
    // Pas de champ OTP dans l'UI dépôt → ne pas bloquer silencieusement Wave/autres
    if (selectedNetwork?.otp_required) {
      if (!otp || otp.trim() === '') {
        return 'Le code OTP est requis';
      }

      if (otp.trim().length < 4) {
        return 'Le code OTP doit contenir au moins 4 caractères';
      }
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
      phoneNumber: '', // No longer need to validate phone input
      // OTP: skip — pas de champ OTP dans l'UI (sinon Wave bloqué sans message)
      otp_code: '',
    };

    setValidationErrors(errors);
    setError('');

    const ok = !Object.values(errors).some(error => error !== '');
    if (!ok && errors.amount) {
      setError(errors.amount);
    }
    return ok;
  };


  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Validate form before submission
    if (!validateForm()) {
      return;
    }

    if (!selectedPlatform || !selectedNetwork) return;

    setLoading(true);
    try {
      const token = localStorage.getItem('accessToken');
      if (!token) throw new Error('Not authenticated');

      // Get the country code from the selected network
      const countryCode = selectedNetwork.country_code?.toLowerCase(); // Default to 'ci' if not specified

      const transactionData: any = {
        type_trans: 'deposit',
        amount: formData.amount,
        app_id: selectedPlatform.id,
        network_id: selectedNetwork.id,
        phone_number: selectedPhone ? stripPhoneIndication(selectedPhone.phone) : '',
        user_app_id: selectedBetId,
        source: 'web',
      };



      // const response = await api.post(`/blaffa/transaction?country_code=${countryCode}`, {
      //   type_trans: 'deposit',
      //   amount: formData.amount,
      //   phone_number: formData.phoneNumber,
      //   network_id: selectedNetwork.id,
      //   app_id: selectedPlatform.id,
      //   user_app_id: formData.betid
      // }, {
      //   headers: { Authorization: `Bearer ${token}` }
      // });

      // Add OTP to payload if required
      if (selectedNetwork.otp_required && formData.otp_code) {
        transactionData.otp_code = formData.otp_code;
      }

      const response = await api.post(`/blaffa/transaction?country_code=${countryCode}`, transactionData, {
        headers: { Authorization: `Bearer ${token}` }
      });

      const transaction = response.data;
      setLastTransaction(transaction);
      setSelectedTransaction({ transaction });

      setSuccess('Transaction initiée avec succès !');

      // Reset form
      setFormData({ amount: '', phoneNumber: '', betid: '', otp_code: '' });
      setValidationErrors({ amount: '', phoneNumber: '', otp_code: '' });

      // Automatically finalize the transaction
      await finalizeTransaction(transaction);
    } catch (error) {
      console.error('Transaction error:', error);
      //     if (
      //       typeof err === 'object' &&
      //       err !== null &&
      //       'response' in err &&
      //       typeof (err as { response?: unknown }).response === 'object'
      //     ) {
      //       const response = (err as { response?: { data?: { detail?: string } } }).response;
      //       setError(response?.data?.detail || 'Failed to process transaction');
      //     } else {
      //       setError('Failed to process transaction');
      //     }
      //   } finally {
      //     setLoading(false);
      //   }
      // };

     handleApiError(error)
    } finally {
      setLoading(false);
    }
  };
  
  const handleApiError = (error: unknown) => {
    if (typeof error === 'string') {
      setError(error);
    } else if (error && typeof error === 'object' && 'response' in error) {
      const { status, data } = (error as ApiError).response || {};
      if (status === 400 && data) {
        const errorMessages = [];
        if (data.amount) errorMessages.push(`Amount: ${Array.isArray(data.amount) ? data.amount[0] : data.amount}`);
        setError(errorMessages.length > 0 ? errorMessages.join('\n') : data.detail || 'Validation error');
      } else {
        setError(data?.detail || 'An error occurred');
      }
    } else {
      setError('An unexpected error occurred');
      if (!isAxiosError(error) || !error.response) {
        setIsConnectionError(true);
      }
    }

    if (isAxiosError(error) && error.response) {
      const { status, data } = error.response;
      if (status === 400 && data) {
        const errorMessages = [];
        if (data.amount) errorMessages.push(`Amount: ${Array.isArray(data.amount) ? data.amount[0] : data.amount}`);
        if (data.phone_number) errorMessages.push(`Phone: ${Array.isArray(data.phone_number) ? data.phone_number[0] : data.phone_number}`);
        if (data.network_id) errorMessages.push(`Network: ${Array.isArray(data.network_id) ? data.network_id[0] : data.network_id}`);
        if (data.user_app_id) errorMessages.push(`Bet ID: ${Array.isArray(data.user_app_id) ? data.user_app_id[0] : data.user_app_id}`);
        if (data.reference) errorMessages.push(`Reference: ${Array.isArray(data.reference) ? data.reference[0] : data.reference}`);
        if (data.detail) errorMessages.push(data.detail);
        if (errorMessages.length === 0) errorMessages.push(t('Invalid data. Please check your input.'));
        setError(errorMessages.join('\n'));
      } else if (status === 401) {
        setError(t('Your session has expired. Please log in again.'));
      } else if (status === 403) {
        setError(t('You do not have permission to perform this action.'));
      } else if (status === 404) {
        setError(t('The requested resource was not found.'));
      } else if (status === 429) {
        setError(t('Too many requests. Please wait a moment and try again.'));
      } else if (status >= 500) {
        setError(t('Server error. Please try again later.'));
      } else {
        setError(t('An error occurred. Please try again.'));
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
        
        // Calculate remaining time (5 minutes expiry)
        const createdTime = new Date(response.data.created_at).getTime();
        const currentTime = new Date().getTime();
        const diffInSeconds = Math.floor((currentTime - createdTime) / 1000);
        const remaining = Math.max(0, 300 - diffInSeconds);
        setTimeLeft(remaining);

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

    try {
      const response = await api.post('/blaffa/finalize-transaction-user', {
        reference: transactionToFinalize.reference,
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });

      const ok = response.status === 200 || response.status === 201;
      if (ok) {
        const isWave =
          transactionToFinalize.network?.name?.toLowerCase() === 'wave';
        // Le paiement (lien, numéro Wave à copier, USSD) se fait sur la page détail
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
    }
  };

  
  const cancelTransaction = async (): Promise<boolean> => {
    const token = localStorage.getItem('accessToken');
    if (!token || !lastTransaction) return false;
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
    }
  };

  const closeTransactionDetails = () => {
    setIsModalOpen(false);
    setSelectedTransaction(null);
    setTransactionLink(null); // Reset link when closing modal
  };

  // Attempt automatic dialer redirect
  const attemptDialerRedirect = (ussdCode: string): void => {
    try {
      const link = document.createElement('a');
      // Encode # as %23 for dialer compatibility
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

  const renderStep = () => {
    switch (currentStep) {
      case 'selectId':
        return (
          <div>
            <StepTitle title="Choisissez votre plateforme" hint="Le compte de pari à recharger." />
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
            <StepTitle
              title="Votre ID de joueur"
              hint={<>Compte {selectedPlatform?.public_name || selectedPlatform?.name} à créditer.</>}
            />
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
                router.push(`/bet_id/?origin=deposit&platform=${encodeURIComponent(platformName)}&platform_id=${platformId}`);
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
            <StepTitle title="Moyen de paiement" hint="Le réseau Mobile Money avec lequel vous payez." />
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
            <StepTitle
              title="Numéro de paiement"
              hint={<>Le numéro {selectedNetwork?.public_name || selectedNetwork?.name} qui va payer.</>}
            />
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

      case 'enterDetails': {
        const limits = getDepositLimits();
        const amountNum = parseFloat(formData.amount);
        const invalid = !!formData.amount && (amountNum < limits.min || amountNum > limits.max);
        const bonusPercent = selectedPlatform?.deposit_bonus_percent ? parseFloat(String(selectedPlatform.deposit_bonus_percent)) : 0;
        const totalWithBonus = !isNaN(amountNum) && amountNum > 0 ? amountNum + (amountNum * bonusPercent) / 100 : 0;
        return (
          <form onSubmit={(e) => { e.preventDefault(); if (validateForm()) setCurrentStep('summary'); }} className="space-y-5">
            <StepTitle title="Combien voulez-vous déposer ?" />
            <AmountField
              value={formData.amount}
              onChange={handleInputChange}
              min={limits.min}
              max={limits.max}
              invalid={invalid}
              presets={amountPresets(limits.min, limits.max)}
              onPreset={(v) => setFormData((prev: any) => ({ ...prev, amount: String(v) }))}
            />
            {bonusPercent > 0 && totalWithBonus > 0 && (
              <Notice tone="ok" icon={<Gift className="h-4 w-4" />}>
                Vous recevrez <b>{formatXof(totalWithBonus)}</b> (+{bonusPercent}% de bonus)
              </Notice>
            )}
            {validationErrors.amount && <p className="px-1 text-[13px] text-[var(--bad)]">{validationErrors.amount}</p>}

            <Card className="overflow-hidden divide-y divide-[var(--soft-line)]">
              <OptionRow
                leading={<LogoBox src={selectedNetwork?.image} size={40} />}
                title={<span className="tabular-nums">{selectedPhone ? formatPhoneWithCountryCode(selectedPhone.phone) : '—'}</span>}
                subtitle={`Payé avec ${selectedNetwork?.public_name || selectedNetwork?.name || ''}`}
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

            {selectedNetwork?.deposit_message && (
              <Notice tone="info" icon={<Info className="h-4 w-4" />}>{selectedNetwork.deposit_message}</Notice>
            )}
            {selectedNetwork?.tape_code && (
              <Notice tone="ok" icon={<Hash className="h-4 w-4" />}>
                Code à taper : <b className="font-mono">{selectedNetwork.tape_code}</b>
              </Notice>
            )}
            {selectedPlatform?.deposit_message && (
              <Notice tone="warn" icon={<AlertTriangle className="h-4 w-4" />}>{selectedPlatform.deposit_message}</Notice>
            )}
            {error && <Notice tone="bad" icon={<XCircle className="h-4 w-4" />}>{error}</Notice>}

            <PrimaryButton type="submit" loading={loading} disabled={!formData.amount || !selectedPhone || invalid}>
              Continuer
            </PrimaryButton>
          </form>
        );
      }
      case 'summary':
        return (
          <div className="space-y-4">
            <Card className="overflow-hidden">
              <div className="px-5 pb-5 pt-6 text-center">
                <IconTile tone="ok" size={48} className="mx-auto rounded-2xl animate-soft-pop"><ArrowDownLeft className="h-6 w-6" /></IconTile>
                <p className="mt-3 text-[13px] text-[var(--ink-3)]">Vous déposez</p>
                <p className="mt-0.5 text-[36px] font-bold tracking-tight tabular-nums">
                  {formatXof(formData.amount ? parseInt(formData.amount) : lastTransaction?.amount ?? 0)}
                </p>
              </div>
              <div className="mx-5 border-t border-dashed border-[var(--soft-line)]" />
              <div className="divide-y divide-[var(--soft-line)] px-5 pb-2">
                <SummaryRow label="Plateforme">
                  <span className="inline-flex items-center gap-2">
                    {(selectedPlatform?.image || lastTransaction?.app?.image) && <img src={selectedPlatform?.image || lastTransaction?.app?.image} alt="" className="h-5 w-5 rounded object-contain" />}
                    {selectedPlatform?.public_name || selectedPlatform?.name || lastTransaction?.app?.public_name || lastTransaction?.app?.name}
                  </span>
                </SummaryRow>
                <SummaryRow label="ID joueur"><span className="font-mono">{selectedBetId || lastTransaction?.user_app_id}</span></SummaryRow>
                <SummaryRow label="Paiement">
                  <span className="inline-flex items-center gap-2">
                    {(selectedNetwork?.image || lastTransaction?.network?.image) && <img src={selectedNetwork?.image || lastTransaction?.network?.image} alt="" className="h-5 w-5 rounded object-contain" />}
                    {selectedNetwork?.public_name || selectedNetwork?.name || lastTransaction?.network?.public_name || lastTransaction?.network?.name}
                  </span>
                </SummaryRow>
                <SummaryRow label="Téléphone"><span className="tabular-nums">{formatPhoneWithCountryCode(selectedPhone?.phone || lastTransaction?.phone_number || '')}</span></SummaryRow>
              </div>
            </Card>

            {!lastTransaction && (
              <Notice tone="info" icon={<ShieldCheck className="h-4 w-4" />}>
                <span className="text-[var(--ink-2)]">
                  En confirmant, vous déclarez effectuer ce paiement avec vos propres fonds, avoir au moins 18 ans et agir de votre plein gré. Aucun remboursement ou annulation n’est possible après validation. BLAFFA agit uniquement comme intermédiaire technique et n’exerce aucune influence sur les paris, gains ou pertes. En cas de non-réception, contactez immédiatement le support WhatsApp officiel de BLAFFA.
                </span>
              </Notice>
            )}

            {lastTransaction && !lastTransaction.transaction_link && lastTransaction.ussd_code && (
              <Card className="p-4">
                <p className="text-[12px] font-semibold uppercase tracking-wide text-[var(--ink-3)]">Code USSD</p>
                <div className="mt-2 flex items-center justify-between gap-3">
                  <span className="break-all font-mono text-[22px] font-bold tracking-widest">{lastTransaction.ussd_code}</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(lastTransaction.ussd_code!).then(() => {
                        setUssdCopied(true);
                        setTimeout(() => setUssdCopied(false), 2000);
                      });
                    }}
                    className={`soft-press inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-semibold transition-colors ${ussdCopied ? 'bg-[var(--ok-tint)] text-[var(--ok)]' : 'bg-[var(--info-tint)] text-[var(--info)]'}`}
                  >
                    {ussdCopied ? <><Check className="h-4 w-4" />Copié</> : <><Copy className="h-4 w-4" />Copier</>}
                  </button>
                </div>
              </Card>
            )}

            {lastTransaction ? (
              <>
                <div className="flex items-center justify-between px-1">
                  <StatusPill status={lastTransaction.status} />
                  {timeLeft !== null && timeLeft > 0 && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--warn-tint)] px-3 py-1 font-mono text-[13px] font-bold text-[var(--warn)]">
                      <Clock className="h-3.5 w-3.5" />{formatTime(timeLeft)}
                    </span>
                  )}
                  {timeLeft === 0 && <span className="text-[13px] font-semibold text-[var(--bad)]">Expiré</span>}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <PrimaryButton variant="outline" className="text-[var(--bad)]" disabled={loading} onClick={async () => { await cancelTransaction(); }}>
                    Annuler
                  </PrimaryButton>
                  <PrimaryButton loading={loading} disabled={timeLeft !== null && timeLeft <= 0} onClick={async () => { await finalizeTransaction(); }}>
                    {timeLeft !== null && timeLeft <= 0 ? 'Expiré' : 'Finaliser'}
                  </PrimaryButton>
                </div>
              </>
            ) : (
              <div className="space-y-2 pt-1">
                <PrimaryButton loading={loading} onClick={handleSubmit}>
                  {loading ? 'Traitement…' : 'Confirmer le dépôt'}
                </PrimaryButton>
                <PrimaryButton variant="ghost" disabled={loading} onClick={() => setCurrentStep('enterDetails')}>
                  Modifier
                </PrimaryButton>
              </div>
            )}
          </div>
        );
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
        return "Dépôt";
      case 'manageBetId':
        return "Dépôt - ID Utilisateur";
      case 'selectNetwork':
        return "Dépôt - Réseau";
      case 'selectPhone':
        return "Dépôt - Numéro de télé...";
      case 'enterDetails':
        return "Confirmer le paiement";
      case 'summary':
        return "Confirmer le dépôt";
      default:
        return "Dépôt";
    }
  };

  const stepIndex: Record<string, number> = { selectId: 1, manageBetId: 2, selectNetwork: 3, selectPhone: 4, addPhone: 4, enterDetails: 5, summary: 6 };
  const stepLabel: Record<string, string> = {
    selectId: 'Plateforme', manageBetId: 'ID joueur', selectNetwork: 'Paiement', selectPhone: 'Numéro', addPhone: 'Numéro', enterDetails: 'Montant', summary: 'Confirmation',
  };
  const goBack = () => {
    if (currentStep === 'selectId') router.back();
    else if (currentStep === 'manageBetId') setCurrentStep('selectId');
    else if (currentStep === 'selectNetwork') setCurrentStep('manageBetId');
    else if (currentStep === 'selectPhone') setCurrentStep('selectNetwork');
    else if (currentStep === 'addPhone') setCurrentStep('selectPhone');
    else if (currentStep === 'enterDetails') setCurrentStep('selectPhone');
    else if (currentStep === 'summary') setCurrentStep('enterDetails');
  };

  return (
    <Screen>
      <PageHeader title="Dépôt" onBack={goBack} hideBack={pendingTxNotice} />
      <FlowProgress step={stepIndex[currentStep] || 1} total={6} label={stepLabel[currentStep]} />

      <div className="px-5 pb-28 pt-2">
        {pendingTxNotice && (
          <Notice tone="warn" icon={<AlertTriangle className="h-4 w-4" />} className="mb-4">
            Votre dernière transaction attend d&apos;être finalisée. Finalisez-la ou annulez-la avant d&apos;en créer une nouvelle.
          </Notice>
        )}
        {error && currentStep !== 'addPhone' && currentStep !== 'enterDetails' && (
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

      {/* Lien de paiement */}
      <Sheet open={!!(showPaymentModal && transactionLink)} onClose={() => setShowPaymentModal(false)}>
        <IconTile tone="info" size={56} className="mx-auto rounded-2xl animate-soft-pop"><Zap className="h-7 w-7" /></IconTile>
        <h3 className="mt-4 text-center text-[20px] font-semibold">Paiement requis</h3>
        <Notice tone="warn" icon={<AlertTriangle className="h-4 w-4" />} className="mt-4">
          Vérifiez bien que vous payez avec le numéro <b>{selectedPhone?.phone}</b>. En cas d&apos;erreur, contactez immédiatement le support Blaffa.
        </Notice>
        <div className="mt-5 space-y-2">
          <a
            href={transactionLink || '#'}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              setShowPaymentModal(false);
              setTimeout(() => {
                if (typeof window !== 'undefined' && lastTransaction) window.location.href = `/transaction/detail?id=${lastTransaction.id}`;
              }, 100);
            }}
            className="soft-press flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1f4e9c] text-[15px] font-semibold text-white shadow-[0_8px_20px_-8px_rgba(31,78,156,0.55)]"
          >
            Continuer le paiement <ArrowRight className="h-4 w-4" />
          </a>
          <PrimaryButton
            variant="ghost"
            onClick={() => {
              setShowPaymentModal(false);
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
          <p className="mt-1.5 px-1 text-[12.5px] text-[var(--ink-3)]">{t("Entrez le numéro sans le préfixe +225")}</p>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <PrimaryButton variant="outline" onClick={() => { setShowEditPhoneModal(false); setPhoneToEdit(null); setNewPhoneNumber(''); }}>{t("Annuler")}</PrimaryButton>
          <PrimaryButton onClick={handleEditPhone} disabled={!newPhoneNumber.trim()}>{t("Modifier")}</PrimaryButton>
        </div>
      </Sheet>
    </Screen>
  );
}