'use client';

import { useState, useEffect } from 'react';
import RegisterForm from '../../components/RegisterForm';
import Image from 'next/image';
import { transformDriveLink } from '@/lib/link-utils';

export default function RegisterPage() {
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
            <div className="pointer-events-none absolute -right-20 -top-16 h-56 w-56 rounded-full bg-[#1f4e9c]/[0.06] animate-soft-float" />
            <div className="relative z-10 mx-auto w-full max-w-md pb-10 pt-10">
                <div className="mb-8 flex items-center gap-3 animate-soft-rise">
                    <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-2xl bg-white shadow-[var(--soft-shadow)]">
                        <Image src="/logo.jpg" alt="Blaffa" width={40} height={40} className="object-contain" />
                    </div>
                    <span className="text-[22px] font-bold tracking-tight text-[#1f4e9c] dark:text-[#9bbaf3]">Blaffa</span>
                </div>
                <div className="animate-soft-rise [animation-delay:80ms]">
                    <RegisterForm />
                </div>
            </div>
        </div>
    );
}
