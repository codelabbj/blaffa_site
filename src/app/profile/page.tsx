'use client';

import { useEffect, useState } from 'react';
import Head from 'next/head';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'next/navigation';
import { useTheme } from '@/components/ThemeProvider';
import { toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import api from '@/lib/axios';
import { Pencil, Shield, LogOut, Trash2, HelpCircle, CheckCircle2, Moon, Clock, FileText, AlertTriangle } from 'lucide-react';
import { Card, IconTile, ListRow, PageHeader, PrimaryButton, Screen, SectionTitle } from '@/components/ui/kit';
import { getCache, setCache, clearCache, CACHE_KEYS } from '@/lib/cache';
import NotificationChannelsPanel, { useNotificationChannelStatus } from '@/components/NotificationChannelsPanel';
import { ProfileSkeleton } from '@/components/skeletons/PageSkeletons';

export default function Profile() {
  const { t } = useTranslation();
  const { theme, toggleTheme } = useTheme();
  const router = useRouter();

  const [formData, setFormData] = useState(() => {
    const cached = getCache<any>(CACHE_KEYS.USER_PROFILE);
    return {
      firstName: cached?.first_name || '',
      lastName: cached?.last_name || '',
      email: cached?.email || '',
      phoneCode: '',
      phoneNumber: cached?.phone_number || '',
      phone: cached?.phone || '',
      status: cached?.status || '',
    };
  });

  const [loading, setLoading] = useState(() => {
    const cached = getCache(CACHE_KEYS.USER_PROFILE);
    return !cached || !(cached as { email?: string }).email;
  });
  const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const { refresh: refreshChannelStatus } = useNotificationChannelStatus();

  // Fetch user profile metrics/data
  useEffect(() => {
    const token = localStorage.getItem('accessToken');
    if (!token) {
      router.push('/');
      return;
    }

    const fetchData = async () => {
      const hadCache = !!getCache(CACHE_KEYS.USER_PROFILE);
      try {
        const profileResponse = await api.get(`/auth/me`);
        if (profileResponse.status !== 200) throw new Error(t('Failed to fetch user data'));
        const profileData = profileResponse.data;
        setCache(CACHE_KEYS.USER_PROFILE, profileData);
        setFormData((prev) => ({
          ...prev,
          firstName: profileData.first_name || '',
          lastName: profileData.last_name || '',
          email: profileData.email || '',
          phoneNumber: profileData.phone_number || '',
          phone: profileData.phone || '',
          status: profileData.status || '',
        }));
        refreshChannelStatus();
      } catch (error: unknown) {
        console.error('Error fetching profile data:', error);
        if (!hadCache) setLoading(false);
        return;
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [t, router]);

  const handleLogout = () => {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    clearCache();
    toast.info(t('Logged out successfully.'));
    router.push('/');
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText !== formData.email) {
      toast.error(t('Please type your email correctly to confirm deletion'));
      return;
    }

    const token = localStorage.getItem('accessToken');
    if (!token) {
      toast.error(t('You must be logged in to delete your account.'));
      return;
    }

    try {
      const response = await api.delete(`/auth/delete_account`);
      if (response.status !== 200) {
        throw new Error(t('Failed to delete account'));
      }

      localStorage.removeItem('accessToken');
      localStorage.removeItem('refreshToken');
      clearCache();
      toast.success(t('Account deleted successfully!'));
      router.push('/');
    } catch (error: unknown) {
      console.error('Error deleting account:', error);
      setShowDeleteConfirmation(false);
    }
  };

  if (loading) {
    return <ProfileSkeleton />;
  }

  const initials = ((formData.firstName?.[0] || '') + (formData.lastName?.[0] || '')).toUpperCase() || 'B';
  const isVerified = formData.status === 'verify';
  const iconCls = 'h-[18px] w-[18px]';

  return (
    <Screen className="pb-28">
      <Head>
        <title>{t('Profile')}</title>
      </Head>
      <PageHeader large hideBack title="Profil" />

      <div className="space-y-6 px-5 stagger">
        {/* Carte identité */}
        <Card className="flex items-center gap-4 p-4">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[#1f4e9c] text-xl font-semibold text-white shadow-[0_8px_20px_-8px_rgba(31,78,156,0.6)] animate-soft-pop">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[17px] font-semibold">{formData.firstName} {formData.lastName}</p>
            <p className="truncate text-[13px] text-[var(--ink-3)]">{formData.email}</p>
            <span className={`mt-1.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${isVerified ? 'bg-[var(--ok-tint)] text-[var(--ok)]' : 'bg-[var(--warn-tint)] text-[var(--warn)]'}`}>
              {isVerified ? <CheckCircle2 className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
              {isVerified ? 'Compte vérifié' : 'Vérification en attente'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => router.push('/profile/edit')}
            aria-label="Modifier le profil"
            className="soft-press flex h-10 w-10 items-center justify-center rounded-full bg-[var(--info-tint)] text-[var(--info)]"
          >
            <Pencil className="h-4 w-4" />
          </button>
        </Card>

        <Card className="p-4">
          <NotificationChannelsPanel mode="profile" showHeader onStatusChange={refreshChannelStatus} />
        </Card>

        <section>
          <SectionTitle>Préférences</SectionTitle>
          <Card className="overflow-hidden">
            <ListRow
              icon={<IconTile tone="violet" size={36} className="rounded-xl"><Moon className={iconCls} /></IconTile>}
              title="Mode sombre"
              onClick={toggleTheme}
              right={
                <span className={`relative h-7 w-12 rounded-full transition-colors duration-300 ${theme.mode === 'dark' ? 'bg-[#1f4e9c]' : 'bg-[var(--soft-line)]'}`}>
                  <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${theme.mode === 'dark' ? 'translate-x-[22px]' : 'translate-x-0.5'}`} />
                </span>
              }
            />
          </Card>
        </section>

        <section>
          <SectionTitle>Compte</SectionTitle>
          <Card className="overflow-hidden divide-y divide-[var(--soft-line)]">
            <ListRow chevron icon={<IconTile tone="info" size={36} className="rounded-xl"><Shield className={iconCls} /></IconTile>} title="Modifier le mot de passe" onClick={() => router.push('/profile/security/password')} />
            <ListRow chevron icon={<IconTile tone="ok" size={36} className="rounded-xl"><HelpCircle className={iconCls} /></IconTile>} title="Support & assistance" onClick={() => router.push('/contact')} />
            <ListRow chevron icon={<IconTile tone="neutral" size={36} className="rounded-xl"><FileText className={iconCls} /></IconTile>} title="Politique de confidentialité" onClick={() => router.push('/privacy-policy')} />
          </Card>
        </section>

        <Card className="overflow-hidden divide-y divide-[var(--soft-line)]">
          <ListRow icon={<IconTile tone="neutral" size={36} className="rounded-xl"><LogOut className={iconCls} /></IconTile>} title="Se déconnecter" onClick={handleLogout} />
          <ListRow danger icon={<IconTile tone="bad" size={36} className="rounded-xl"><Trash2 className={iconCls} /></IconTile>} title="Supprimer mon compte" onClick={() => { setDeleteConfirmText(''); setShowDeleteConfirmation(true); }} />
        </Card>

        <p className="pt-2 text-center text-[12px] text-[var(--ink-3)]">Blaffa</p>
      </div>

      {/* Suppression du compte — feuille du bas */}
      {showDeleteConfirmation && (
        <div className="fixed inset-0 z-[60] flex flex-col justify-end">
          <div className="absolute inset-0 bg-black/40 animate-in fade-in duration-200" onClick={() => setShowDeleteConfirmation(false)} />
          <div className="relative rounded-t-[28px] bg-[var(--soft-surface)] px-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] pt-3 shadow-2xl animate-in slide-in-from-bottom-10 duration-300">
            <div className="mx-auto mb-5 h-1.5 w-10 rounded-full bg-[var(--soft-line)]" />
            <IconTile tone="bad" size={52} className="mx-auto rounded-2xl"><AlertTriangle className="h-6 w-6" /></IconTile>
            <h2 className="mt-4 text-center text-[19px] font-semibold">{t('Delete Account Permanently')}</h2>
            <p className="mx-auto mt-1.5 max-w-xs text-center text-[14px] text-[var(--ink-2)]">
              {t('This action cannot be undone.')} Saisissez votre e-mail pour confirmer.
            </p>
            <input
              type="text"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder={formData.email}
              className="mt-5 h-[52px] w-full rounded-2xl border border-[var(--soft-line)] bg-[var(--soft-muted)] px-4 text-[15px] text-[var(--ink)] outline-none transition focus:border-[var(--bad)] focus:ring-4 focus:ring-[var(--bad-tint)]"
            />
            <div className="mt-4 grid grid-cols-2 gap-3">
              <PrimaryButton variant="outline" onClick={() => setShowDeleteConfirmation(false)}>{t('Cancel')}</PrimaryButton>
              <PrimaryButton variant="danger" disabled={deleteConfirmText !== formData.email} onClick={handleDeleteAccount}>
                {t('Delete My Account')}
              </PrimaryButton>
            </div>
          </div>
        </div>
      )}
    </Screen>
  );
}
