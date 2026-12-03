"use client";

import React, { useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  countUnread,
  fetchNotificationsPage,
  getUnreadCountFromCache,
} from '@/lib/notifications';
import { subscribeRealtimeEvents } from '@/lib/realtime-events';
import { useWebSocket, FALLBACK_POLL_MS } from '@/context/WebSocketContext';

const BottomNavbar = () => {
    const pathname = usePathname();
    const [isAuthenticated, setIsAuthenticated] = React.useState(false);
    const [unreadCount, setUnreadCount] = React.useState(0);
    const { isConnected } = useWebSocket();

    const refreshCount = React.useCallback(async () => {
        if (!localStorage.getItem('accessToken')) {
            setUnreadCount(0);
            return;
        }
        try {
            const { results } = await fetchNotificationsPage(1);
            setUnreadCount(countUnread(results));
        } catch {
            setUnreadCount(getUnreadCountFromCache());
        }
    }, []);

    useEffect(() => {
        setIsAuthenticated(!!localStorage.getItem('accessToken'));
        setUnreadCount(getUnreadCountFromCache());
    }, [pathname]);

    useEffect(() => {
        if (!isAuthenticated) return;

        refreshCount();

        const unsubscribe = subscribeRealtimeEvents((event) => {
            if (event.kind === 'notification' && !event.notification.is_read) {
                setUnreadCount((c) => c + 1);
            }
        });

        const onRead = () => refreshCount();
        window.addEventListener('blaffa:notification-read', onRead);

        let intervalId: ReturnType<typeof setInterval> | undefined;
        if (!isConnected) {
            intervalId = setInterval(refreshCount, FALLBACK_POLL_MS);
        }

        return () => {
            unsubscribe();
            window.removeEventListener('blaffa:notification-read', onRead);
            if (intervalId) clearInterval(intervalId);
        };
    }, [isAuthenticated, isConnected, refreshCount]);

    const navItems = [
        {
            label: 'Accueil',
            href: isAuthenticated ? '/dashboard' : '/',
            icon: '🏠',
        },
        {
            label: 'Notification',
            href: '/notifications',
            icon: '🔔',
        },
        {
            label: 'Historiques',
            href: '/all_transactions',
            icon: '🕘',
        },
        {
            label: 'Profil',
            href: isAuthenticated ? '/profile' : '/login',
            icon: '👤',
        },
    ];

    return (
        <nav className="bx-nav">
            <div>
                {navItems.map((item) => {
                    const currentPath = pathname || '/';
                    const isActive = item.label === 'Accueil'
                        ? currentPath === '/' || currentPath.startsWith('/dashboard')
                        : item.href !== '/' && currentPath.startsWith(item.href);
                    return (
                        <Link key={item.label} href={item.href} className={`bx-nv bx-press ${isActive ? 'on' : ''}`}>
                            <span className="g">
                                {item.icon}
                                {item.label === 'Notification' && unreadCount > 0 && (
                                    <span className="cnt">{unreadCount > 9 ? '9+' : unreadCount}</span>
                                )}
                            </span>
                            {item.label}
                        </Link>
                    );
                })}
            </div>
        </nav>
    );
};

export default BottomNavbar;
