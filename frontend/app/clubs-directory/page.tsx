'use client';

import { useEffect, useState } from 'react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { PageHeader } from '@/components/ui/PageHeader';
import { useAuth } from '@/hooks/useAuth';
import { useRouter } from 'next/navigation';
import { clubService, Club } from '@/services/clubService';
import { X } from 'lucide-react';
import Image from 'next/image';
import { formatDateDDMMYYYY } from '@/lib/dateUtils';

function getRoleName(role: unknown): string {
  if (!role) return '';
  if (typeof role === 'string') return role;
  if (typeof role === 'object' && role !== null && 'name' in role) return (role as { name: string }).name;
  return '';
}

export default function ClubsDirectoryPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [clubs, setClubs] = useState<Club[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedClub, setSelectedClub] = useState<Club | null>(null);

  const roleName = getRoleName(user?.role);
  const hasAccess = ['StudentWelfare', 'StudentCouncil'].includes(roleName);

  useEffect(() => {
    if (!hasAccess) {
      router.replace('/dashboard');
      return;
    }

    const fetchClubs = async () => {
      try {
        const data = await clubService.getAllClubs();
        setClubs(data);
      } catch {
        // Handle error silently
      } finally {
        setLoading(false);
      }
    };

    fetchClubs();
  }, [hasAccess, router]);

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-gray-50 dark:bg-gray-950 pb-12">
        <PageHeader title="Clubs Directory" />

        <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <p className="text-gray-500 dark:text-gray-400">Loading clubs...</p>
            </div>
          ) : clubs.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-gray-500 dark:text-gray-400">No clubs found</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {clubs.map((club) => (
                <button
                  key={club.id}
                  onClick={() => setSelectedClub(club)}
                  className="bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl shadow-sm overflow-hidden hover:shadow-lg hover:border-transparent transition-all duration-200 hover:-translate-y-1 text-left"
                >
                  <div className="p-6 flex items-center gap-4">
                    {/* Club Logo */}
                    <div className="w-16 h-16 rounded-lg flex-shrink-0 bg-gray-100 dark:bg-gray-800 flex items-center justify-center overflow-hidden">
                      {club.image ? (
                        <Image
                          src={club.image}
                          alt={club.name}
                          width={64}
                          height={64}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-blue-400 to-blue-600 flex items-center justify-center">
                          <span className="text-white font-bold text-xl">
                            {club.name.charAt(0).toUpperCase()}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Club Info */}
                    <div className="min-w-0 flex-1">
                      <h3 className="text-base font-bold text-gray-900 dark:text-white truncate">{club.name}</h3>
                      {club.member_count !== undefined && (
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">{club.member_count} members</p>
                      )}
                      {club.is_banned && (
                        <p className="text-xs text-red-600 dark:text-red-300 font-semibold mt-1">🚫 Banned</p>
                      )}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </main>

        {/* Modal */}
        {selectedClub && (
          <div
            className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 animate-in fade-in duration-200"
            onClick={() => setSelectedClub(null)}
          >
            <div
              className="bg-white dark:bg-gray-900 rounded-2xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto animate-in zoom-in-95 duration-300"
              onClick={e => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="sticky top-0 flex items-center justify-between p-6 border-b border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900">
                <div className="flex items-center gap-4 min-w-0 flex-1">
                  <div className="w-12 h-12 rounded-lg flex-shrink-0 bg-gray-100 dark:bg-gray-800 flex items-center justify-center overflow-hidden">
                    {selectedClub.image ? (
                      <Image
                        src={selectedClub.image}
                        alt={selectedClub.name}
                        width={48}
                        height={48}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-blue-400 to-blue-600 flex items-center justify-center">
                        <span className="text-white font-bold text-sm">
                          {selectedClub.name.charAt(0).toUpperCase()}
                        </span>
                      </div>
                    )}
                  </div>
                  <h2 className="text-2xl font-bold text-gray-900 dark:text-white truncate">{selectedClub.name}</h2>
                </div>
                <button
                  onClick={() => setSelectedClub(null)}
                  className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors flex-shrink-0"
                >
                  <X size={24} />
                </button>
              </div>

              {/* Modal Content */}
              <div className="p-6 space-y-6">
                {/* Description */}
                {selectedClub.description && (
                  <div>
                    <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">
                      Description
                    </p>
                    <p className="text-sm text-gray-700 dark:text-gray-200 leading-relaxed">{selectedClub.description}</p>
                  </div>
                )}

                {/* Faculty Advisors */}
                {selectedClub.faculty_advisors && selectedClub.faculty_advisors.length > 0 && (
                  <div>
                    <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-3">
                      Faculty Advisors
                    </p>
                    <div className="space-y-2">
                      {selectedClub.faculty_advisors.map((advisor) => (
                        <div
                          key={advisor.id}
                          className="p-3 bg-gray-50 dark:bg-gray-950 border border-gray-100 dark:border-gray-800 rounded-lg"
                        >
                          <p className="text-sm font-semibold text-gray-900 dark:text-white">{advisor.name}</p>
                          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">@{advisor.username}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Stats Grid */}
                <div className="grid grid-cols-2 gap-4">
                  {/* Member Count */}
                  {selectedClub.member_count !== undefined && (
                    <div className="p-4 bg-blue-50 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-900 rounded-xl">
                      <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">
                        Members
                      </p>
                      <p className="text-2xl font-bold text-blue-600 dark:text-blue-200">{selectedClub.member_count}</p>
                    </div>
                  )}

                  {/* Ban Status */}
                  {selectedClub.is_banned && (
                    <div className="p-4 bg-red-50 dark:bg-red-950/30 border border-red-100 dark:border-red-900 rounded-xl">
                      <p className="text-xs font-medium text-red-700 dark:text-red-200 uppercase tracking-wider mb-2">
                        🚫 Status
                      </p>
                      <p className="text-sm font-semibold text-red-700 dark:text-red-200">Banned</p>
                      {selectedClub.banned_at && (
                        <p className="text-xs text-red-600 dark:text-red-300 mt-1">
                          {formatDateDDMMYYYY(selectedClub.banned_at)}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Ban Reason */}
                {selectedClub.is_banned && selectedClub.ban_reason && (
                  <div className="p-4 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-lg">
                    <p className="text-xs font-semibold text-red-700 dark:text-red-200 mb-2">Ban Reason</p>
                    <p className="text-sm text-red-700 dark:text-red-200">{selectedClub.ban_reason}</p>
                  </div>
                )}

                {/* Created Date */}
                {selectedClub.created_at && (
                  <div className="text-xs text-gray-500 dark:text-gray-400 pt-4 border-t border-gray-100 dark:border-gray-800">
                    Created on {new Date(selectedClub.created_at).toLocaleDateString('en-GB', {
                      year: 'numeric',
                      month: 'long',
                      day: 'numeric'
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}
