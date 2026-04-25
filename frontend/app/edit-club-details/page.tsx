'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { PageHeader } from '@/components/ui/PageHeader';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { clubService, Club } from '@/services/clubService';

function getRoleName(role: unknown): string {
  if (!role) return '';
  if (typeof role === 'string') return role;
  if (typeof role === 'object' && role !== null && 'name' in role) return (role as { name: string }).name;
  return '';
}

export default function EditClubDetailsPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const router = useRouter();

  const [club, setClub] = useState<Club | null>(null);
  const [description, setDescription] = useState('');
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [removeLogo, setRemoveLogo] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const roleName = getRoleName(user?.role);

  useEffect(() => {
    if (!user) return;
    if (roleName !== 'ClubMember') {
      router.replace('/dashboard');
      return;
    }

    clubService.getMyClub()
      .then((res) => {
        setClub(res);
        setDescription(res.description || '');
      })
      .catch((error: { response?: { status?: number } }) => {
        if (error?.response?.status === 404) {
          addToast('error', 'No Club Found', 'Your account is not linked to a club yet.');
        } else {
          addToast('error', 'Load Failed', 'Could not load club details.');
        }
      })
      .finally(() => setLoading(false));
  }, [user, roleName, router, addToast]);

  const logoPreview = useMemo(() => {
    if (logoFile) return URL.createObjectURL(logoFile);
    if (!removeLogo) return club?.image || '';
    return '';
  }, [logoFile, removeLogo, club?.image]);

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      const updated = await clubService.updateMyClubDetails({
        description,
        image: logoFile,
        remove_image: removeLogo,
      });
      setClub(updated);
      setDescription(updated.description || '');
      setLogoFile(null);
      setRemoveLogo(false);
      addToast('success', 'Updated', 'Club details saved successfully.');
    } catch {
      addToast('error', 'Update Failed', 'Could not update club details.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
        <PageHeader title="Edit Club Details" />
        <main className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-100 dark:border-gray-800 shadow-sm p-6 space-y-6">
            {loading ? (
              <p className="text-sm text-gray-500 dark:text-gray-400">Loading club details...</p>
            ) : !club ? (
              <div className="space-y-4">
                <p className="text-sm text-gray-500 dark:text-gray-400">Club details are unavailable for your account.</p>
                <Link href="/dashboard" className="inline-block text-sm text-blue-600 hover:underline">Back to Dashboard</Link>
              </div>
            ) : (
              <>
                <div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide">Club</p>
                  <h2 className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{club.name}</h2>
                </div>

                <div className="space-y-2">
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-200">Club Description</label>
                  <textarea
                    rows={5}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-500"
                    placeholder="Write a short description about your club"
                    disabled={submitting}
                  />
                </div>

                <div className="space-y-3">
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-200">Club Logo</label>
                  {logoPreview ? (
                    <img src={logoPreview} alt="Club logo preview" className="w-24 h-24 object-cover rounded-xl border border-gray-200 dark:border-gray-700" />
                  ) : (
                    <div className="w-24 h-24 rounded-xl border border-dashed border-gray-300 dark:border-gray-700 bg-gray-50 dark:bg-gray-950 flex items-center justify-center text-xs text-gray-400 dark:text-gray-500">
                      No logo
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-3">
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        const file = e.target.files?.[0] || null;
                        setLogoFile(file);
                        if (file) setRemoveLogo(false);
                      }}
                      disabled={submitting}
                      className="block text-sm text-gray-600 dark:text-gray-300 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-blue-50 dark:file:bg-blue-950 file:text-blue-700 dark:file:text-blue-200 hover:file:bg-blue-100 dark:hover:file:bg-blue-900"
                    />
                    <label className="inline-flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
                      <input
                        type="checkbox"
                        checked={removeLogo}
                        onChange={(e) => {
                          setRemoveLogo(e.target.checked);
                          if (e.target.checked) setLogoFile(null);
                        }}
                        disabled={submitting}
                      />
                      Remove current logo
                    </label>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    onClick={handleSubmit}
                    disabled={submitting}
                    className="px-5 py-2.5 bg-blue-600 text-white text-sm font-semibold rounded-lg hover:bg-blue-700 disabled:opacity-50"
                  >
                    {submitting ? 'Saving...' : 'Save Club Details'}
                  </button>
                  <Link href="/dashboard" className="px-5 py-2.5 bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200 text-sm font-semibold rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700">
                    Back to Dashboard
                  </Link>
                </div>
              </>
            )}
          </div>
        </main>
      </div>
    </ProtectedRoute>
  );
}
