'use client';

import { useEffect, useState } from 'react';
import Head from 'next/head';
import { useTranslation } from 'react-i18next';
import { User, CreditCard as IdCard, Mail, Phone, Save } from 'lucide-react';
import { FieldLabel, PageHeader, PrimaryButton, Screen, TextField } from '@/components/ui/kit';
import { useTheme } from '@/components/ThemeProvider';
import { toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import api from '@/lib/axios';
import { useRouter } from 'next/navigation';
import { getCache, setCache, CACHE_KEYS } from '@/lib/cache';

export default function EditProfile() {
    const { t } = useTranslation();
    const { theme } = useTheme();
    const router = useRouter();

    const [formData, setFormData] = useState(() => {
        const cached = getCache<any>(CACHE_KEYS.USER_PROFILE);
        return {
            firstName: cached?.first_name || '',
            lastName: cached?.last_name || '',
            email: cached?.email || '',
            phoneCode: '',
            phoneNumber: cached?.phone_number || '',
        };
    });

    const [loading, setLoading] = useState(() => !getCache(CACHE_KEYS.USER_PROFILE));

    useEffect(() => {
        const token = localStorage.getItem('accessToken');
        if (!token) {
            router.push('/');
            return;
        }

        const fetchData = async () => {
            try {
                const profileResponse = await api.get(`/auth/me`);
                if (profileResponse.status !== 200) throw new Error(t('Failed to fetch user data'));
                const profileData = await profileResponse.data;
                setFormData((prev) => ({
                    ...prev,
                    firstName: profileData.first_name || '',
                    lastName: profileData.last_name || '',
                    email: profileData.email || '',
                    phoneNumber: profileData.phone_number || '',
                }));
                setCache(CACHE_KEYS.USER_PROFILE, profileData);
            } catch (error: unknown) {
                console.error('Error fetching profile data:', error);
            } finally {
                setLoading(false);
            }
        };

        fetchData();
    }, [t, router]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
    };

    const handleUpdateDetails = async (e: React.FormEvent) => {
        e.preventDefault();
        const token = localStorage.getItem('accessToken');
        if (!token) {
            toast.error(t('You must be logged in to update your details.'));
            return;
        }

        try {
            const response = await api.patch(`/auth/edit`, {
                first_name: formData.firstName,
                last_name: formData.lastName,
                email: formData.email,
                phone_number: formData.phoneNumber.replace(/\s+/g, ''),
            });

            if (response.status !== 200) {
                throw new Error(t('Failed to update details'));
            }

            toast.success(t('Details updated successfully!'));
            router.push('/profile');
        } catch (error: unknown) {
            console.error('Error updating details:', error);
            toast.error(t('An unexpected error occurred while updating details.'));
        }
    };

    if (loading) {
        return (
            <Screen>
                <PageHeader title="Modifier le profil" backHref="/profile" />
                <div className="space-y-3 px-5 pt-4">
                    {[0, 1, 2, 3].map((i) => <div key={i} className="h-[54px] rounded-2xl skeleton-shimmer" />)}
                </div>
            </Screen>
        );
    }

    const fields = [
        { id: 'firstName', label: 'Prénom', name: 'firstName', icon: User, placeholder: 'Prénom', type: 'text' },
        { id: 'lastName', label: 'Nom', name: 'lastName', icon: IdCard, placeholder: 'Nom', type: 'text' },
        { id: 'email', label: 'E-mail', name: 'email', icon: Mail, placeholder: 'vous@exemple.com', type: 'email' },
        { id: 'phoneNumber', label: 'Téléphone', name: 'phoneNumber', icon: Phone, placeholder: 'Numéro de téléphone', type: 'tel' },
    ];

    return (
        <Screen>
            <Head>
                <title>{t("Modifier le profil")}</title>
            </Head>
            <PageHeader title="Modifier le profil" backHref="/profile" />

            <form onSubmit={handleUpdateDetails} className="mx-auto max-w-lg space-y-4 px-5 pb-24 pt-3 stagger">
                {fields.map((field) => (
                    <div key={field.id}>
                        <FieldLabel>{field.label}</FieldLabel>
                        <div className="relative">
                            <field.icon className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[var(--ink-3)]" />
                            <TextField
                                type={field.type}
                                name={field.name}
                                placeholder={field.placeholder}
                                value={formData[field.name as keyof typeof formData]}
                                onChange={handleChange}
                                className="pl-11"
                                required
                            />
                        </div>
                    </div>
                ))}
                <div className="pt-3">
                    <PrimaryButton type="submit" icon={<Save className="h-5 w-5" />}>Enregistrer</PrimaryButton>
                </div>
            </form>
        </Screen>
    );
}
