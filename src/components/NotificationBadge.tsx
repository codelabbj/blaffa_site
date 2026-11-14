'use client';

import { useNotificationsQuery } from '@/hooks/useBlaffaQueries';
import { countUnread } from '@/lib/notifications';

export default function NotificationBadge({ className = '' }: { className?: string }) {
  const { data } = useNotificationsQuery(1);
  const unread = data?.results ? countUnread(data.results) : 0;

  if (unread === 0) return null;

  return (
    <span
      className={`absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full border-2 border-[var(--soft-surface)] bg-[#f07a6a] px-1 text-[9px] font-bold text-white animate-soft-pop ${className}`}
    >
      {unread > 9 ? '9+' : unread}
    </span>
  );
}
