'use client';

import { useState } from 'react';
import Head from 'next/head';
import { useTranslation } from 'react-i18next';
import { Lock, Eye, EyeOff, Save, ShieldCheck } from 'lucide-react';
import { FieldLabel, IconTile, PageHeader, PrimaryButton, Screen, TextField } from '@/components/ui/kit';
import { useTheme } from '@/components/ThemeProvider';
import { toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import api from '@/lib/axios';
import { useRouter } from 'next/navigation';

export default function ChangePassword() {
    const { t } = useTranslation();
    const { theme } = useTheme();
    const router = useRouter();

    const [formData, setFormData] = useState({
        currentPassword: '',
        newPassword: '',
        confirmPassword: '',
    });

    const [showPassword, setShowPassword] = useState({
        current: false,
        new: false,
        confirm: false,
    });

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
    };

    const togglePasswordVisibility = (field: keyof typeof showPassword) => {
        setShowPassword((prev) => ({ ...prev, [field]: !prev[field] }));
    };

    const handleUpdatePassword = async (e: React.FormEvent) => {
        e.preventDefault();

        if (formData.newPassword !== formData.confirmPassword) {
            toast.error(t('Passwords do not match'));
            return;
        }

        if (formData.newPassword.length < 8) {
            toast.error(t('Password must be at least 8 characters long'));
            return;
        }

        try {
            // Assuming endpoint /auth/set_password or similar. 
            // In Djoser it's /auth/users/set_password/ but let's try /auth/set_password based on project patterns.
            const response = await api.post(`/auth/users/set_password/`, {
                current_password: formData.currentPassword,
                new_password: formData.newPassword,
                re_new_password: formData.confirmPassword,
            });

            if (response.status === 204 || response.status === 200) {
                // Update remembered credentials if they belong to this user
                const CREDS_KEY = 'blaffa_remembered_creds';
                const userEmail = localStorage.getItem('userEmail');
                const savedCreds = localStorage.getItem(CREDS_KEY);

                if (userEmail && savedCreds) {
                    try {
                        const creds = JSON.parse(savedCreds);
                        if (creds.email === userEmail) {
                            localStorage.setItem(CREDS_KEY, JSON.stringify({ ...creds, password: formData.newPassword }));
                        }
                    } catch (e) {
                        console.error('Error updating saved credentials', e);
                    }
                }

                toast.success(t('Password updated successfully!'));
                router.push('/profile');
            }
        } catch (error: any) {
            console.error('Error updating password:', error);
            const data = error.response?.data;
            let errorMessage = t('Failed to update password.');
            
            if (data) {
                if (data.current_password) errorMessage = data.current_password[0];
                else if (data.new_password) errorMessage = data.new_password[0];
                else if (data.non_field_errors) errorMessage = data.non_field_errors[0];
                else if (data.detail) errorMessage = data.detail;
            }
            
            toast.error(errorMessage);
        }
    };

    const fields = [
        { id: 'current', label: 'Mot de passe actuel', name: 'currentPassword' },
        { id: 'new', label: 'Nouveau mot de passe', name: 'newPassword' },
        { id: 'confirm', label: 'Confirmer le nouveau mot de passe', name: 'confirmPassword' },
    ];

    return (
        <Screen>
            <Head>
                <title>{t("Modifier le mot de passe")}</title>
            </Head>
            <PageHeader title="Mot de passe" backHref="/profile" />

            <form onSubmit={handleUpdatePassword} className="mx-auto max-w-lg space-y-4 px-5 pb-24 pt-3 stagger">
                <div className="pb-2 text-center">
                    <IconTile tone="info" size={56} className="mx-auto rounded-[20px]"><ShieldCheck className="h-7 w-7" /></IconTile>
                    <p className="mx-auto mt-3 max-w-[280px] text-[14px] text-[var(--ink-2)]">Choisissez un mot de passe solide que vous n&apos;utilisez nulle part ailleurs.</p>
                </div>
                {fields.map((field) => {
                    const visible = showPassword[field.id as keyof typeof showPassword];
                    return (
                        <div key={field.id}>
                            <FieldLabel>{field.label}</FieldLabel>
                            <div className="relative">
                                <Lock className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[var(--ink-3)]" />
                                <TextField
                                    type={visible ? 'text' : 'password'}
                                    name={field.name}
                                    placeholder="••••••••"
                                    value={formData[field.name as keyof typeof formData]}
                                    onChange={handleChange}
                                    className="pl-11 pr-12"
                                    required
                                />
                                <button
                                    type="button"
                                    onClick={() => togglePasswordVisibility(field.id as keyof typeof showPassword)}
                                    aria-label={visible ? 'Masquer' : 'Afficher'}
                                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-2 text-[var(--ink-3)] transition hover:bg-[var(--soft-muted)]"
                                >
                                    {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                                </button>
                            </div>
                        </div>
                    );
                })}
                <div className="pt-3">
                    <PrimaryButton type="submit" icon={<Save className="h-5 w-5" />}>Enregistrer</PrimaryButton>
                </div>
            </form>
        </Screen>
    );
}
