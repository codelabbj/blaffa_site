'use client';

import Link from 'next/link';
import { useState, useEffect, useRef } from 'react';
import { Receipt } from 'lucide-react';
import { useRouter } from 'next/navigation';
import api from '@/lib/axios';
import { getCache, setCache, CACHE_KEYS } from '@/lib/cache';
import { useWebSocket } from '@/context/WebSocketContext';
import { Card, EmptyState, SectionTitle, TransactionRow, TransactionRowSkeleton } from '@/components/ui/kit';

// Define the App interface
interface App {
  id: string;
  name: string;
  image: string;
  public_name: string;
  is_active: boolean;
}

// Define API response interfaces
/**
 * @typedef {Object} User
 * @property {string} id
 * @property {string} email
 * @property {string} first_name
 * @property {string} last_name
 */
interface User {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
}

/**
 * @typedef {Object} App
 * @property {string} id
 * @property {string} name
 * @property {string} image
 * @property {string} public_name
 * @property {boolean} is_active
 */

/**
 * @typedef {Object} Network
 * @property {number} id
 * @property {string} name
 * @property {string} public_name
 * @property {string} image
 * @property {string} country_code
 * @property {string} indication
 */
interface Network {
  id: number;
  name: string;
  public_name: string;
  image: string;
  country_code: string;
  indication: string;
}

/**
 * @typedef {Object} Network
 * @property {number} id
 * @property {string} name
 * @property {string} public_name
 * @property {string} image
 * @property {string} country_code
 * @property {string} indication
 */

interface Transaction {
  id: string;
  amount: number;
  reference: string;
  type_trans: string;
  status: string;
  created_at: string;
  phone_number: string;
  app: App;
  network: Network;
  user: User;
  user_app_id: string;
  transaction_reference: string | null;
  error_message: string | null;
  net_payable_amount: number | null;
  total_crypto?: string | number;
  crypto?: {
    id: number;
    name: string;
    symbol: string;
    logo: string;
  } | null;
}

// Define the HistoricItem type
type HistoricItem = {
  id: string;
  user: string;
  created_at: string;
  transaction: Transaction;
};

/**
 * @typedef {Object} ApiResponse
 * @property {number} count
 * @property {string|null} next
 * @property {string|null} previous
 * @property {HistoricItem[]} results
 */

export default function TransactionHistory() {
  const [transactions, setTransactions] = useState<HistoricItem[]>(() => getCache<HistoricItem[]>(CACHE_KEYS.RECENT_TRANSACTIONS) || []);
  const [loading, setLoading] = useState(() => !getCache(CACHE_KEYS.RECENT_TRANSACTIONS));
  const [error, setError] = useState<string | null>(null);
  const [page] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const router = useRouter();

  const { addMessageHandler } = useWebSocket();
  // Transactions map to track unique transactions
  const transactionsMapRef = useRef(new Map());

  // Build API URL based on filters and pagination
  const getApiUrl = (pageNumber: number, activeFilter: string) => {
    let apiUrl = `/blaffa/historic${pageNumber > 1 ? `?page=${pageNumber}` : ''}`;

    if (activeFilter === 'deposits') {
      apiUrl = `/blaffa/historic${pageNumber > 1 ? `?page=${pageNumber}&` : '?'}type=deposit`;
    } else if (activeFilter === 'withdrawals') {
      apiUrl = `/blaffa/historic${pageNumber > 1 ? `?page=${pageNumber}&` : '?'}type=withdrawal`;
    }

    return apiUrl;
  };

  // Create a function to generate a composite key for transactions
  const getTransactionKey = (transaction: HistoricItem | Transaction) => {
    // Check for different possible properties to handle various formats
    const id = 'transaction' in transaction
      ? transaction.transaction.id
      : transaction.id;

    if (!id) {
      console.error('Could not extract ID from transaction:', transaction);
      // Generate a fallback ID to prevent errors
      return `unknown-${Math.random().toString(36).substring(2, 11)}`;
    }

    return id.toString();
  };

  // Add this function to cycle through filter options




  // Handle new transaction from WebSocket
  const handleNewTransaction = (transaction: Transaction) => {
    const key = getTransactionKey(transaction);

    // Only add if it matches the current filter
    if (shouldShowTransaction(transaction)) {
      // Check if we already have this transaction
      if (!transactionsMapRef.current.has(key)) {
        // Create a proper HistoricItem
        const historicItem: HistoricItem = {
          id: transaction.id,
          user: transaction.user?.id || '',
          created_at: transaction.created_at,
          transaction: transaction
        };

        // Add to our map
        transactionsMapRef.current.set(key, historicItem);

        // Add to state (at the beginning)
        setTransactions(prev => [historicItem, ...prev]);
      }
    }
  };

  // Handle transaction updates from WebSocket
  const handleTransactionUpdate = (updatedTransaction: Transaction) => {
    const key = getTransactionKey(updatedTransaction);

    console.log('Received update for transaction:', key, updatedTransaction);
    console.log('Does this transaction exist in our map?', transactionsMapRef.current.has(key));

    // Update the transaction in our state
    setTransactions(prev =>
      prev.map(item => {
        if (getTransactionKey(item) === key) {
          // Create updated item with new transaction data
          return {
            ...item,
            transaction: updatedTransaction
          };
        }
        return item;
      })
    );

    // Update the transaction in our map
    if (transactionsMapRef.current.has(key)) {
      const existingItem = transactionsMapRef.current.get(key);
      if (existingItem) {
        const updatedItem = {
          ...existingItem,
          transaction: updatedTransaction
        };
        transactionsMapRef.current.set(key, updatedItem);
      }
    }
  };

  // Filter transactions based on current filter
  const shouldShowTransaction = (item: HistoricItem | Transaction) => {
    const transaction = 'transaction' in item ? item.transaction : item;

    if (!transaction) return false;

    return true;
  };

  // Fetch transactions from API
  const fetchTransactions = async (pageNumber: number, activeFilter: string, silent = false) => {
    const hasCachedData =
      transactions.length > 0 || !!(getCache<HistoricItem[]>(CACHE_KEYS.RECENT_TRANSACTIONS)?.length);

    if (!silent) {
      if (pageNumber > 1) {
        setLoading(true);
      } else if (!hasCachedData) {
        setLoading(true);
      }
    }

    try {
      const apiUrl = getApiUrl(pageNumber, activeFilter);
      console.log('Fetching transactions from:', apiUrl);

      const token = localStorage.getItem('accessToken');
      if (!token) {
        console.error('No access token found');
        setError('You must be logged in to view transactions.');
        if (!silent) setLoading(false);
        return;
      }

      const response = await api.get(apiUrl, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      if (response.status !== 200) {
        const errorData = await response.data;
        console.error('Error Data:', errorData);
        throw new Error(errorData.message);
      }

      const data = response.data;
      console.log('Fetched Transactions:', data);

      // Process the fetched transactions
      if (pageNumber === 1 && !silent) {
        // Reset the transactions map for first page
        transactionsMapRef.current.clear();

        // Check if we got any transactions
        if (data.results && data.results.length > 0) {
          // Add each transaction to the map
          data.results.forEach((tx: HistoricItem) => {
            const key = getTransactionKey(tx);
            transactionsMapRef.current.set(key, tx);
          });

          setTransactions(data.results);
          setCache(CACHE_KEYS.RECENT_TRANSACTIONS, data.results);
        } else {
          // No transactions found
          setTransactions([]);
        }
      } else {
        // For pagination or silent polling, add/update transactions
        const newTransactions: HistoricItem[] = [];
        data.results.forEach((tx: HistoricItem) => {
          const key = getTransactionKey(tx);
          if (!transactionsMapRef.current.has(key)) {
            transactionsMapRef.current.set(key, tx);
            newTransactions.push(tx);
          } else if (silent) {
            transactionsMapRef.current.set(key, tx);
          }
        });

        setTransactions(prev => {
          // If silent polling, update existing ones
          const updatedPrev = silent ? prev.map(item => {
            const key = getTransactionKey(item);
            const fresh = data.results.find((t: HistoricItem) => getTransactionKey(t) === key);
            return fresh || item;
          }) : prev;
          
          return [...newTransactions, ...updatedPrev].sort((a, b) => 
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
          );
        });
      }

      setHasMore(!!data.next);
      setError(null);
    } catch (error) {
      console.error('Error fetching transactions:', error);
      if (error instanceof Error) {
        setError(error.message || 'Failed to load transactions. Please try again.');
        console.error('Error message:', error.message);
      } else {
        setError('Failed to load transactions. Please try again.');
        console.error('Unknown error:', error);
      }

      // Set empty transactions if API failed
      if (pageNumber === 1 && !getCache(CACHE_KEYS.RECENT_TRANSACTIONS)) {
        setTransactions([]);
        transactionsMapRef.current.clear();
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  // Initial fetch and WebSocket listener setup
  useEffect(() => {
    fetchTransactions(1, 'all');

    // Subscribe to global WebSocket messages
    const removeHandler = addMessageHandler((raw) => {
      const data = raw as {
        type?: string;
        transaction?: Transaction;
        message?: string;
      };
      switch (data.type) {
        case 'transaction_update':
          if (data.transaction) handleTransactionUpdate(data.transaction);
          break;
        case 'new_transaction':
          if (data.transaction) handleNewTransaction(data.transaction);
          break;
        case 'error':
          console.error('WebSocket server error:', data.message);
          setError(data.message ?? null);
          break;
        default:
          if (data.transaction) {
            const key = getTransactionKey(data.transaction);
            const exists = transactionsMapRef.current.has(key);
            if (exists) {
              handleTransactionUpdate(data.transaction);
            } else {
              handleNewTransaction(data.transaction);
            }
          }
      }
    });

    return () => {
      removeHandler();
    };
  }, []);

  // Polling for real-time status updates in history
  useEffect(() => {
    const hasPending = transactions.some(item => 
      item.transaction && ['pending', 'payment_init_success', 'en attente'].includes(item.transaction.status.toLowerCase() || '')
    );

    if (!hasPending) return;

    const intervalId = setInterval(() => {
      fetchTransactions(1, 'all', true);
    }, 5000);

    return () => clearInterval(intervalId);
  }, [transactions]);

  // Show transaction details in page
  const openTransactionDetails = (transaction: HistoricItem) => {
    router.push(`/transaction/detail?id=${transaction.transaction.id}`);
  };

  const visible = transactions.slice(0, 5);
  const showSkeleton = loading && page === 1 && transactions.length === 0 && !getCache(CACHE_KEYS.RECENT_TRANSACTIONS);

  return (
    <div>
      <SectionTitle
        action={
          <Link href="/all_transactions" className="soft-press rounded-full px-3 py-1 text-[13px] font-semibold text-[var(--info)] bg-[var(--info-tint)]">
            Voir tout
          </Link>
        }
      >
        Activités récentes
      </SectionTitle>
      <Card className="overflow-hidden">
        {showSkeleton ? (
          <TransactionRowSkeleton count={4} />
        ) : visible.length === 0 ? (
          <EmptyState
            icon={<Receipt className="h-7 w-7" />}
            title="Aucune activité pour l'instant"
            text="Vos dépôts et retraits apparaîtront ici."
          />
        ) : (
          <div className="divide-y divide-[var(--soft-line)]">
            {visible.map((item, i) => (
              <TransactionRow key={item.id} tx={item.transaction} index={i} onClick={() => openTransactionDetails(item)} />
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

