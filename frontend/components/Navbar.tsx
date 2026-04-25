'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { NotificationBell } from '@/components/NotificationBell';
import { DarkModeToggle } from '@/components/DarkModeToggle';

const ALL_BOOKINGS_ROLES = ['Admin', 'StudentWelfare', 'StudentCouncil'];
const ANALYTICS_ROLES = ['Admin', 'StudentWelfare'];
const APPROVE_BOOKINGS_ROLES = ['FacultyAdvisor', 'StudentWelfare', 'Administration', 'SecurityHead', 'Admin'];
const APPROVED_BOOKINGS_ROLES = [...APPROVE_BOOKINGS_ROLES, 'ClubMember'];
const APPROVED_BY_ME_ROLES = ['FacultyAdvisor', 'StudentCouncil', 'StudentWelfare', 'Administration', 'SecurityHead'];

function getRoleName(role: unknown): string {
  if (!role) return '';
  if (typeof role === 'string') return role;
  if (typeof role === 'object' && role !== null && 'name' in role) return (role as { name: string }).name;
  return '';
}

export const Navbar: React.FC = () => {
  const { user, logout, isAuthenticated } = useAuth();
  const router = useRouter();
  const [isMenuOpen, setIsMenuOpen] = React.useState(false);
  const [isAdminOpen, setIsAdminOpen] = React.useState(false);
  const roleName = getRoleName(user?.role);
  const canSeeAllBookings = ALL_BOOKINGS_ROLES.includes(roleName);
  const canSeeAnalytics = ANALYTICS_ROLES.includes(roleName);
  const canSeeApprovalsLink = !['FacultyAdvisor'].includes(roleName) && !!roleName;
  const canSeeAllProposalsLink = roleName === 'Admin' || roleName === 'StudentWelfare';

  const handleLogout = async () => {
    await logout();
    router.push('/login');
  };

  if (!isAuthenticated) return null;

  return (
    <nav className="bg-white dark:bg-gray-900 shadow-md sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          {/* Logo/Brand */}
          <Link href="/dashboard" className="flex items-center gap-2 shrink-0">
            <div className="text-2xl font-bold text-blue-600">VenueNest</div>
          </Link>

          {/* Center Menu */}
          <div className="hidden md:flex items-center gap-6">
            <Link href="/venues" className="text-gray-700 dark:text-gray-200 hover:text-blue-600 dark:hover:text-blue-400 transition-colors">
              Venues
            </Link>
            <Link href="/bookings" className="text-gray-700 dark:text-gray-200 hover:text-blue-600 dark:hover:text-blue-400 transition-colors">
              Book
            </Link>
            <Link href="/my-bookings" className="text-gray-700 dark:text-gray-200 hover:text-blue-600 dark:hover:text-blue-400 transition-colors">
              My Bookings
            </Link>
            {canSeeAllBookings && (
              <Link href="/all-bookings" className="text-gray-700 dark:text-gray-200 hover:text-blue-600 dark:hover:text-blue-400 transition-colors">
                All Bookings
              </Link>
            )}
            {canSeeAllProposalsLink && (
              <Link href="/all-proposals" className="text-gray-700 dark:text-gray-200 hover:text-blue-600 dark:hover:text-blue-400 transition-colors">
                All Proposals
              </Link>
            )}
            {canSeeApprovalsLink && (
              <Link href="/approvals" className="text-gray-700 dark:text-gray-200 hover:text-blue-600 dark:hover:text-blue-400 transition-colors">
                Approvals
              </Link>
            )}
            {APPROVED_BOOKINGS_ROLES.includes(roleName) && (
              <Link href="/approved-bookings" className="text-gray-700 dark:text-gray-200 hover:text-blue-600 dark:hover:text-blue-400 transition-colors">
                Approved Bookings
              </Link>
            )}
            {APPROVED_BY_ME_ROLES.includes(roleName) && (
              <Link href="/approved-by-me" className="text-gray-700 dark:text-gray-200 hover:text-blue-600 dark:hover:text-blue-400 transition-colors">
                Approved by Me
              </Link>
            )}
            {canSeeAnalytics && (
              <Link href="/analytics" className="text-gray-700 dark:text-gray-200 hover:text-blue-600 dark:hover:text-blue-400 transition-colors">
                Analytics
              </Link>
            )}
            {roleName === 'Admin' && (
              <div className="relative">
                <button
                  onClick={() => setIsAdminOpen(v => !v)}
                  className="flex items-center gap-1 text-gray-700 dark:text-gray-200 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                >
                  Manage
                  <span className="text-xs">▾</span>
                </button>
                {isAdminOpen && (
                  <>
                    <div className="absolute left-0 top-full mt-1 w-44 bg-white dark:bg-gray-900 rounded-lg shadow-xl border border-gray-200 dark:border-gray-700 z-50">
                      <Link href="/admin/users" onClick={() => setIsAdminOpen(false)}
                        className="block px-4 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-t-lg">
                        User Management
                      </Link>
                      <Link href="/admin/clubs" onClick={() => setIsAdminOpen(false)}
                        className="block px-4 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800">
                        Club Management
                      </Link>
                      <Link href="/admin/venues" onClick={() => setIsAdminOpen(false)}
                        className="block px-4 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800">
                        Venue Management
                      </Link>
                      <Link href="/admin/important-messages" onClick={() => setIsAdminOpen(false)}
                        className="block px-4 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-b-lg">
                        Important Messages
                      </Link>
                    </div>
                    <div className="fixed inset-0 z-40" onClick={() => setIsAdminOpen(false)} />
                  </>
                )}
              </div>
            )}
          </div>

          {/* Right Side - Notifications & User Menu */}
          <div className="flex items-center gap-4">
            <NotificationBell />
            <DarkModeToggle />

            {/* User Menu */}
            <div className="relative">
              <button
                onClick={() => setIsMenuOpen(!isMenuOpen)}
                className="flex items-center gap-2 p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-colors"
              >
                <div className="w-8 h-8 bg-blue-600 rounded-full flex items-center justify-center text-white text-sm font-semibold">
                  {user?.first_name?.charAt(0) || user?.username?.charAt(0) || '?'}
                </div>
                <span className="hidden sm:inline text-sm text-gray-700 dark:text-gray-200">{user?.username}</span>
              </button>

              {/* Dropdown Menu */}
              {isMenuOpen && (
                <>
                  <div className="absolute right-0 mt-2 w-48 bg-white dark:bg-gray-900 rounded-lg shadow-xl border border-gray-200 dark:border-gray-700">
                    <Link
                      href="/dashboard"
                      className="block px-4 py-2 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-t-lg"
                      onClick={() => setIsMenuOpen(false)}
                    >
                      Dashboard
                    </Link>
                    <button
                      onClick={() => {
                        handleLogout();
                        setIsMenuOpen(false);
                      }}
                      className="w-full text-left px-4 py-2 text-red-600 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-b-lg"
                    >
                      Logout
                    </button>
                  </div>
                  <div
                    onClick={() => setIsMenuOpen(false)}
                    className="fixed inset-0 z-30"
                  />
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </nav>
  );
};