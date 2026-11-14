'use client';

import { useState, useEffect } from 'react';
import LoginForm from '../../components/LoginForm'; // Adjust path if needed
import Image from 'next/image';
import { transformDriveLink } from '@/lib/link-utils';

export default function LoginPage() {
    const [downloadApkLink, setDownloadApkLink] = useState('');

    useEffect(() => {
        const fetchSettings = async () => {
            try {
                const response = await fetch('https://api.blaffa.net/blaffa/v2/setting/', {
                    method: 'GET',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                });

                if (response.ok) {
                    const settingsData = await response.json();
                    const settings = Array.isArray(settingsData) ? settingsData[0] : settingsData;
                    const rawDownloadLink = settings?.dowload_apk_link || settings?.download_apk_link;
                    if (rawDownloadLink) {
                        setDownloadApkLink(rawDownloadLink);
                    }
                }
            } catch (error) {
                console.error('Error fetching settings for download link:', error);
            }
        };

        fetchSettings();
    }, []);

    return (
        <div className="relative flex min-h-screen flex-col overflow-hidden bg-[var(--soft-bg)] px-6 pt-[env(safe-area-inset-top)] text-[var(--ink)]">
            {/* Formes décoratives douces, couleurs pleines */}
            <div className="pointer-events-none absolute -right-20 -top-16 h-56 w-56 rounded-full bg-[#1f4e9c]/[0.06] animate-soft-float" />
            <div className="pointer-events-none absolute -left-16 top-40 h-32 w-32 rounded-full bg-[#f07a6a]/[0.07] animate-soft-float [animation-delay:1.4s]" />

            <div className="relative z-10 mx-auto w-full max-w-md pb-10 pt-10">
                <div className="mb-8 flex items-center gap-3 animate-soft-rise">
                    <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-2xl bg-white shadow-[var(--soft-shadow)]">
                        <Image src="/logo.jpg" alt="Blaffa" width={40} height={40} className="object-contain" />
                    </div>
                    <span className="text-[22px] font-bold tracking-tight text-[#1f4e9c] dark:text-[#9bbaf3]">Blaffa</span>
                </div>
                <div className="animate-soft-rise [animation-delay:80ms]">
                    <LoginForm />
                </div>
                {downloadApkLink && (
                    <div className="mt-8 flex justify-center animate-soft-rise [animation-delay:120ms]">
                        <a
                            href={transformDriveLink(downloadApkLink)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="soft-press inline-flex items-center gap-2 rounded-full border border-[var(--soft-line)] bg-[var(--soft-surface)] px-4 py-2 text-[12px] font-semibold text-[var(--ink-2)] shadow-[var(--soft-shadow)]"
                        >
                            Application Android
                        </a>
                    </div>
                )}
            </div>
        </div>
    );
}
