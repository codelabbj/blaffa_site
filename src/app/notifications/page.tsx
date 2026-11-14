'use client';

import React, { useEffect, useState, useRef } from 'react';
import { Bell, BellOff, CheckCheck, RefreshCw, ArrowDownLeft, ArrowUpRight, Gift, Ticket } from 'lucide-react';
import { Card, EmptyState, IconTile, PageHeader, Screen, formatShortDate, type TileTone } from '@/components/ui/kit';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'next/navigation';
import { useTheme } from '../../components/ThemeProvider';
import {
  AppNotification,
  applyReadState,
  fetchNotificationsPage,
  loadReadCache,
  markAllNotificationsRead,
  markNotificationRead,
} from '@/lib/notifications';
import { getCache, setCache, CACHE_KEYS } from '@/lib/cache';
import { useWebSocket, FALLBACK_POLL_MS } from '@/context/WebSocketContext';
import { subscribeRealtimeEvents } from '@/lib/realtime-events';
import { NotificationsSkeleton, ShimmerBone } from '@/components/skeletons/PageSkeletons';


export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<AppNotification[]>(() => {
    const cached = getCache<AppNotification[]>(CACHE_KEYS.NOTIFICATIONS);
    return cached ? applyReadState(cached) : [];
  });
  const [error, setError] = useState<string | null>('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(() => !(getCache<AppNotification[]>(CACHE_KEYS.NOTIFICATIONS)?.length));
  const [hasMore, setHasMore] = useState(true);
  const [selectedNotifications, setSelectedNotifications] = useState<Set<string>>(new Set());
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const lastFetchTimeRef = useRef<number>(0);



  const observerRef = useRef<IntersectionObserver | null>(null);
  // const lastNotificationRef = useRef<HTMLDivElement | null>(null);

  const { t } = useTranslation();
  const router = useRouter();
  const { theme } = useTheme();
  const { isConnected } = useWebSocket();

  const readCacheRef = useRef<Set<string>>(loadReadCache());

  const prependNotification = (notification: AppNotification) => {
    console.log('📋 [Notifications Page] Prepending notification:', notification);
    setNotifications((prev) => {
      if (prev.some((n) => n.id === notification.id)) {
        console.log('📋 [Notifications Page] Notification already exists, skipping');
        return prev;
      }
      const next = [notification, ...prev];
      syncNotificationsCache(next);
      console.log('📋 [Notifications Page] Notifications updated');
      return next;
    });
  };

  const syncNotificationsCache = (items: AppNotification[]) => {
    setCache(CACHE_KEYS.NOTIFICATIONS, items);
  };

  const fetchNotifications = async (pageNum = 1) => {
    const accessToken = localStorage.getItem('accessToken');
    if (!accessToken) {
      setLoading(false);
      setNotifications([]);
      setHasMore(false);
      return;
    }

    const hasCache = pageNum === 1 && !!(getCache<AppNotification[]>(CACHE_KEYS.NOTIFICATIONS)?.length);
    if (pageNum === 1 && !hasCache) setLoading(true);

    const now = Date.now();
    if (now - lastFetchTimeRef.current < 1000 && pageNum === 1) {
      return;
    }
    lastFetchTimeRef.current = now;

    try {
      const { results, hasMore: more } = await fetchNotificationsPage(pageNum);

      if (results.length > 0) {
        if (pageNum === 1) {
          setNotifications(results);
          syncNotificationsCache(results);
        } else {
          setNotifications((prev) => {
            const merged = [...prev, ...results];
            syncNotificationsCache(merged);
            return merged;
          });
        }
        setHasMore(more);
      } else if (pageNum === 1) {
        setNotifications([]);
        syncNotificationsCache([]);
        setHasMore(false);
      } else {
        setHasMore(false);
      }
      setError(null);
    } catch (err) {
      console.error('Failed to load notifications:', err);
      setError('Failed to load notifications');
      setHasMore(false);
    } finally {
      setLoading(false);
    }
  };

  const markAsRead = async (id: string) => {
    try {
      await markNotificationRead(id);
      readCacheRef.current.add(String(id));
      setNotifications((prev) => {
        const next = prev.map((n) => (n.id === String(id) ? { ...n, is_read: true } : n));
        syncNotificationsCache(next);
        return next;
      });
    } catch (err) {
      console.error('Failed to mark notification as read:', err);
    }
  };

  const markAllAsRead = async () => {
    try {
      const ids = notifications.map((n) => n.id);
      await markAllNotificationsRead(ids);
      ids.forEach((id) => readCacheRef.current.add(String(id)));
      setNotifications((prev) => {
        const next = prev.map((n) => ({ ...n, is_read: true }));
        syncNotificationsCache(next);
        return next;
      });
    } catch (err) {
      console.error('Failed to mark all notifications as read:', err);
    }
  };

  const markSelectedAsRead = async () => {
    try {
      await Promise.all([...selectedNotifications].map((id) => markNotificationRead(id)));
      selectedNotifications.forEach((id) => readCacheRef.current.add(String(id)));
      setNotifications((prev) => {
        const next = prev.map((n) =>
          selectedNotifications.has(n.id) ? { ...n, is_read: true } : n
        );
        syncNotificationsCache(next);
        return next;
      });
      setSelectedNotifications(new Set());
      setIsSelectionMode(false);
    } catch (err) {
      console.error('Failed to mark selected notifications as read:', err);
    }
  };

  // Toggle selection mode
  const toggleSelectionMode = () => {
    setIsSelectionMode(!isSelectionMode);
    setSelectedNotifications(new Set());
  };

  // Toggle notification selection
  const toggleNotificationSelection = (id: string) => {
    const newSelection = new Set(selectedNotifications);
    if (newSelection.has(id)) {
      newSelection.delete(id);
    } else {
      newSelection.add(id);
    }
    setSelectedNotifications(newSelection);
  };

  // Select all notifications
  const selectAllNotifications = () => {
    const allIds = new Set(notifications.map(n => n.id));
    setSelectedNotifications(allIds);
  };

  // Clear all selections
  const clearAllSelections = () => {
    setSelectedNotifications(new Set());
  };

  // Format date
  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const day = String(date.getDate()).padStart(2, '0');
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const month = months[date.getMonth()];
    const year = date.getFullYear();
    
    let hours = date.getHours();
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const ampm = hours >= 12 ? 'AM' : 'PM';
    const displayHours = hours % 12 || 12;
    
    return `${day} ${month}, ${year} : ${displayHours}:${minutes} ${ampm}`;
  };

  // Render notification content, parsing HTML if present, or linkifying plain text
  const renderNotificationContent = (content: string) => {
    if (!content || typeof content !== 'string') return null;

    // Check if content contains HTML tags (e.g. <ul>, <p>, <strong>, etc.)
    const hasHtml = /<[a-z][\s\S]*>/i.test(content);

    if (hasHtml) {
      return (
        <div
          className="break-words [&_a]:text-blue-600 [&_a]:dark:text-blue-400 [&_a]:hover:underline [&_a]:font-medium [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mb-3 [&_p]:last:mb-0 whitespace-pre-wrap text-[15px] leading-relaxed"
          dangerouslySetInnerHTML={{ __html: content }}
          onClick={(e) => {
            const target = e.target as HTMLElement;
            if (target.tagName === 'A' || target.closest('a')) {
              e.stopPropagation();
            }
          }}
        />
      );
    }

    // Split plain text by double newlines (\n\n or \r\n\r\n) to get paragraph blocks
    const paragraphs = content.replace(/\r\n/g, '\n').split('\n\n');

    return (
      <div className="text-[15px] leading-relaxed">
        {paragraphs.map((para, paraIndex) => {
          if (para.trim() === '') return null;

          // URL regex pattern
          const urlPattern = /(https?:\/\/[^\s]+)/g;
          const parts = para.split(urlPattern);

          return (
            <p key={paraIndex} className="mb-3.5 last:mb-0 whitespace-pre-wrap leading-relaxed">
              {parts.map((part, index) => {
                if (part.match(urlPattern)) {
                  return (
                    <a
                      key={index}
                      href={part}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-600 dark:text-blue-400 hover:underline font-medium break-all"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {part}
                    </a>
                  );
                }
                return <span key={index}>{part}</span>;
              })}
            </p>
          );
        })}
      </div>
    );
  };




  // Add this function before the return statement
  const lastNotificationElement = (node: HTMLDivElement | null) => {
    if (loading) return;

    if (observerRef.current) observerRef.current.disconnect();

    observerRef.current = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting && hasMore) {
        setPage(prev => prev + 1);
        fetchNotifications(page + 1);
      }
    });

    if (node) observerRef.current.observe(node);
  };




  // Initial fetch + WebSocket realtime (fallback poll if disconnected)
  useEffect(() => {
    console.log('📋 [Notifications Page] Component mounted, setting up subscriptions');
    fetchNotifications(1);

    const unsubscribe = subscribeRealtimeEvents((event) => {
      console.log('📋 [Notifications Page] Received realtime event:', event);
      if (event.kind === 'notification') {
        prependNotification(event.notification);
      }
    });

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        fetchNotifications(1);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    let intervalId: ReturnType<typeof setInterval> | undefined;
    if (!isConnected) {
      intervalId = setInterval(() => fetchNotifications(1), FALLBACK_POLL_MS);
    }

    return () => {
      console.log('📋 [Notifications Page] Component unmounting, cleaning up');
      unsubscribe();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (intervalId) clearInterval(intervalId);
      if (observerRef.current) {
        observerRef.current.disconnect();
      }
    };
  }, [isConnected]);

  // Auto-mark all notifications as read when page loads and there are unread ones
  useEffect(() => {
    if (unreadCount > 0 && notifications.length > 0) {
      markAllAsRead();
    }
  }, [notifications]);


  const unreadCount = notifications.filter(n => !n.is_read).length;

  const toneFor = (title: string): { tone: TileTone; icon: React.ReactNode } => {
    const tt = (title || '').toLowerCase();
    if (tt.includes('dépôt') || tt.includes('depot') || tt.includes('recharge')) return { tone: 'ok', icon: <ArrowDownLeft className="h-5 w-5" /> };
    if (tt.includes('retrait')) return { tone: 'bad', icon: <ArrowUpRight className="h-5 w-5" /> };
    if (tt.includes('bonus') || tt.includes('parrain') || tt.includes('promo')) return { tone: 'warn', icon: <Gift className="h-5 w-5" /> };
    if (tt.includes('coupon')) return { tone: 'violet', icon: <Ticket className="h-5 w-5" /> };
    return { tone: 'info', icon: <Bell className="h-5 w-5" /> };
  };

  return (
    <Screen className="pb-28">
      <PageHeader
        large
        hideBack
        title="Notifications"
        subtitle={
          <span className="inline-flex items-center gap-1.5">
            <span className={`h-1.5 w-1.5 rounded-full ${isConnected ? 'bg-[var(--ok)] animate-pulse' : 'bg-[var(--warn)]'}`} />
            {isConnected ? 'Mises à jour en direct' : 'Hors ligne'}
            {unreadCount > 0 && <> · {unreadCount} non lue{unreadCount > 1 ? 's' : ''}</>}
          </span>
        }
        right={
          <>
            {unreadCount > 0 && (
              <button type="button" onClick={markAllAsRead} className="soft-press flex h-10 items-center gap-1.5 rounded-full bg-[var(--info-tint)] px-3.5 text-[13px] font-semibold text-[var(--info)]">
                <CheckCheck className="h-4 w-4" /> Tout lire
              </button>
            )}
            <button
              type="button"
              onClick={() => fetchNotifications(1)}
              disabled={loading}
              aria-label="Actualiser"
              className="soft-press flex h-10 w-10 items-center justify-center rounded-full bg-[var(--soft-surface)] text-[var(--ink-2)] shadow-[var(--soft-shadow)] disabled:opacity-60"
            >
              <RefreshCw className={`h-[18px] w-[18px] ${loading ? 'animate-spin' : ''}`} />
            </button>
          </>
        }
      />

      <div className="px-5">
        {error && (
          <div className="mb-4 rounded-2xl bg-[var(--bad-tint)] px-4 py-3 text-[14px] text-[var(--bad)] animate-soft-rise">{error}</div>
        )}

        {loading && notifications.length === 0 && !getCache<AppNotification[]>(CACHE_KEYS.NOTIFICATIONS)?.length ? (
          <NotificationsSkeleton />
        ) : notifications.length === 0 ? (
          <Card>
            <EmptyState icon={<BellOff className="h-7 w-7" />} title="Aucune notification" text="Vous serez averti ici à chaque dépôt, retrait ou annonce." />
          </Card>
        ) : (
          <div className="space-y-2.5">
            {notifications.map((notification, index) => {
              const { tone, icon } = toneFor(notification.title);
              return (
                <div
                  key={notification.id}
                  ref={index === notifications.length - 1 ? lastNotificationElement : null}
                  onClick={() => { if (!notification.is_read) markAsRead(notification.id); }}
                  className={`relative flex gap-3.5 rounded-[22px] border p-4 transition-colors duration-500 animate-soft-rise ${notification.is_read
                    ? 'border-[var(--soft-line)] bg-[var(--soft-surface)]'
                    : 'border-transparent bg-[var(--info-tint)]'}`}
                  style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}
                >
                  <IconTile tone={tone}>{icon}</IconTile>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start gap-2">
                      <h3 className="flex-1 text-[15px] font-semibold leading-snug text-[var(--ink)]">{notification.title}</h3>
                      <span className="shrink-0 pt-0.5 text-[11.5px] text-[var(--ink-3)]">{formatShortDate(notification.created_at)}</span>
                    </div>
                    <div className="notification-content mt-1 text-[14px] leading-relaxed text-[var(--ink-2)]">
                      {renderNotificationContent(notification.content)}
                    </div>
                  </div>
                  {!notification.is_read && (
                    <span className="absolute right-3 top-3 h-2 w-2 rounded-full bg-[#1f4e9c] animate-soft-pop" />
                  )}
                </div>
              );
            })}
            {loading && hasMore && (
              <div className="space-y-2.5 py-2">
                <ShimmerBone className="h-20 w-full rounded-[22px]" />
                <ShimmerBone className="h-20 w-full rounded-[22px]" delay={0.1} />
              </div>
            )}
          </div>
        )}
      </div>
    </Screen>
  );
}
