"use client";

import React, { useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Bell, History, User } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTheme } from './ThemeProvider';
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
    const { theme } = useTheme();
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
            icon: Home,
        },
        {
            label: 'Notification',
            href: '/notifications',
            icon: Bell,
        },
        {
            label: 'Historiques',
            href: '/all_transactions',
            icon: History,
        },
        {
            label: 'Profil',
            href: isAuthenticated ? '/profile' : '/login',
            icon: User,
        },
    ];

    return (
        <nav className={cn(
            "fixed bottom-0 left-0 right-0 z-50 safe-area-bottom",
            theme.mode === 'dark'
                ? 'bg-[#121a2c] border-t border-[#222a40]'
                : 'bg-white border-t border-[#eceef4] shadow-[0_-6px_20px_-12px_rgba(23,35,70,0.12)]'
        )}>
            <div className="max-w-md mx-auto px-3 h-16 flex items-center justify-between">
                {navItems.map((item) => {
                    const currentPath = pathname || '/';
                    let isActive = false;

                    if (item.label === 'Accueil') {
                        isActive = currentPath === '/' || currentPath.startsWith('/dashboard');
                    } else {
                        isActive = item.href !== '/' && currentPath.startsWith(item.href);
                    }

                    const Icon = item.icon;
                    const activeColor = theme.mode === 'dark' ? 'text-[#9bbaf3]' : 'text-[#1f4e9c]';
                    const idleColor = theme.mode === 'dark' ? 'text-neutral-500' : 'text-neutral-400';

                    return (
                        <Link
                            key={item.label}
                            href={item.href}
                            className="flex flex-col items-center justify-center gap-1 min-w-0 flex-1 soft-press"
                        >
                            <div className="relative h-8 w-14 flex items-center justify-center">
                                <span
                                    aria-hidden
                                    className={cn(
                                        "absolute inset-0 rounded-full transition-all duration-300 ease-out",
                                        theme.mode === 'dark' ? 'bg-[#7ea6ee]/15' : 'bg-[#eaf0fb]',
                                        isActive ? 'opacity-100 scale-100' : 'opacity-0 scale-50'
                                    )}
                                />
                                <Icon
                                    key={isActive ? 'on' : 'off'}
                                    size={20}
                                    strokeWidth={isActive ? 2.2 : 1.8}
                                    className={cn(
                                        "relative transition-colors duration-300",
                                        isActive ? `${activeColor} animate-soft-pop` : idleColor
                                    )}
                                />
                                {item.label === 'Notification' && unreadCount > 0 && (
                                    <span className={cn(
                                        "absolute top-0 right-2.5 min-w-[16px] h-4 px-1 bg-[#f07a6a] text-white text-[9px] font-bold rounded-full flex items-center justify-center border-2 animate-soft-pop",
                                        theme.mode === 'dark' ? 'border-[#121a2c]' : 'border-white'
                                    )}>
                                        {unreadCount > 9 ? '9+' : unreadCount}
                                    </span>
                                )}
                            </div>
                            <span className={cn(
                                "text-[11px] transition-colors duration-300",
                                isActive ? `font-semibold ${activeColor}` : `font-medium ${idleColor}`
                            )}>
                                {item.label}
                            </span>
                        </Link>
                    );
                })}
            </div>
        </nav>
    );
};

export default BottomNavbar;
