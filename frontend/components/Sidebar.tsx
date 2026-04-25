'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { useRouter } from 'next/navigation';
import {
  Building2, CalendarCheck, CalendarPlus, Calendar, House, LogOut,
  BookPlus, BookOpen, BarChart2, CheckSquare,
  Users, Shield, FileText, AlertOctagon
} from 'lucide-react';
import { getUserAvatarUrl } from '@/lib/avatarUtils';
import { ProfileModal } from './ProfileModal';

const ALL_BOOKINGS_ROLES = ['Admin', 'StudentWelfare', 'StudentCouncil'];
const ANALYTICS_ROLES = ['Admin', 'StudentWelfare'];
const CLUBS_DIRECTORY_ROLES = ['StudentWelfare', 'StudentCouncil'];
const APPROVE_BOOKINGS_ROLES = ['FacultyAdvisor', 'StudentWelfare', 'Administration', 'SecurityHead', 'Admin'];
const APPROVED_BY_ME_ROLES = ['FacultyAdvisor', 'StudentCouncil', 'StudentWelfare', 'Administration', 'SecurityHead'];

function getRoleName(role: unknown): string {
  if (!role) return '';
  if (typeof role === 'string') return role;
  if (typeof role === 'object' && role !== null && 'name' in role) return (role as { name: string }).name;
  return '';
}

export const Sidebar: React.FC = () => {
  const { user, logout, isAuthenticated } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const roleName = getRoleName(user?.role);
  const isAdmin = roleName === 'Admin';
  // These roles can approve bookings but cannot access the "All Bookings" page
  const hasApprovalsOnly = ['FacultyAdvisor', 'Administration', 'SecurityHead'].includes(roleName);
  const isSecurityOrAdministration = roleName === 'Administration' || roleName === 'SecurityHead';
  const isStudentWelfare = roleName === 'StudentWelfare';
  const canSeeAllBookings = ALL_BOOKINGS_ROLES.includes(roleName);
  const canSeeAnalytics = ANALYTICS_ROLES.includes(roleName);
  const canSeeClubsDirectory = CLUBS_DIRECTORY_ROLES.includes(roleName);

  const handleLogout = async () => {
    await logout();
    router.push('/login');
  };

  const [showProfile, setShowProfile] = useState(false);

  if (!isAuthenticated) return null;

  const isActive = (path: string) => pathname.startsWith(path);

  const navLinkClass = (path: string) =>
    `flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
      isActive(path)
        ? 'bg-blue-500 text-white'
        : 'text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800'
    }`;

  return (
    <>
      <aside className="w-64 bg-white dark:bg-gray-900 border-r border-gray-200 dark:border-gray-700 fixed left-0 top-0 h-screen overflow-y-auto z-50 flex flex-col hidden md:flex">
      {/* Header */}
      <div className="px-6 py-3 h-16 flex items-center justify-start gap-3 border-b border-gray-200 dark:border-gray-700">
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-200">
          <Building2 size={18} />
        </span>
        <h1 className="text-2xl font-semibold text-black dark:text-white">VenueNest</h1>
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-4 space-y-2 mt-4">
        <p className='text-xs text-gray-500/80 dark:text-gray-400 tracking-widest mb-4 uppercase'>Overview</p>
        <Link href="/dashboard" className={navLinkClass('/dashboard')} title="Dashboard">
          <House size={20} />
          <span>Dashboard</span>
        </Link>

        <Link href="/venues" className={navLinkClass('/venues')} title="Venues">
          <Building2 size={20} />
          <span>Browse Venues</span>
        </Link>

        <Link href="/calendar" className={navLinkClass('/calendar')} title="Calendar">
          <Calendar size={20} />
          <span>Calendar</span>
        </Link>

        {(canSeeAllBookings || hasApprovalsOnly) && (
          <Link href="/approvals" className={navLinkClass('/approvals')} title="Approvals">
            <CheckSquare size={20} />
            <span>Approvals</span>
          </Link>
        )}

        {APPROVED_BY_ME_ROLES.includes(roleName) && (
          <Link href="/approved-by-me" className={navLinkClass('/approved-by-me')} title="Approved by Me">
            <CheckSquare size={20} />
            <span>Approved by Me</span>
          </Link>
        )}

        {(isStudentWelfare || isAdmin) && (
          <Link href="/all-proposals" className={navLinkClass('/all-proposals')} title="All Proposals">
            <FileText size={20} />
            <span>All Proposals</span>
          </Link>
        )}

        <p className='text-xs text-gray-500/80 dark:text-gray-400 tracking-widest mt-8 mb-2 uppercase'>Bookings</p>

        <Link href="/proposals" className={navLinkClass('/proposals')} title="Proposals">
          <BookPlus size={20} />
          <span>Create Proposal</span>
        </Link>

        <Link href="/bookings" className={navLinkClass('/bookings')} title="Create Booking">
          <CalendarPlus size={20} />
          <span>Create Booking</span>
        </Link>

        <Link href="/my-bookings" className={navLinkClass('/my-bookings')} title="My Bookings">
          <CalendarCheck size={20} />
          <span>My Bookings</span>
        </Link>

        {/* Roles that can see all bookings / approvals */}
        {canSeeAllBookings && (
          <>
            <p className='text-xs text-gray-500/80 dark:text-gray-400 tracking-widest mt-8 mb-2 uppercase'>Administration</p>
            <Link href="/all-bookings" className={navLinkClass('/all-bookings')} title="All Bookings">
              <BookOpen size={20} />
              <span>All Bookings</span>
            </Link>
            {!isStudentWelfare && (
              <Link href="/approvals" className={navLinkClass('/approvals')} title="Approvals">
                <CheckSquare size={20} />
                <span>Approvals</span>
              </Link>
            )}
            {APPROVE_BOOKINGS_ROLES.includes(roleName) && (
              <Link href="/approved-bookings" className={navLinkClass('/approved-bookings')} title="Approved Bookings">
                <CheckSquare size={20} />
                <span>Approved Bookings</span>
              </Link>
            )}
          </>
        )}

        {/* Faculty Advisor / Administration / SecurityHead: can approve bookings but cannot see all bookings */}
        {!canSeeAllBookings && hasApprovalsOnly && isSecurityOrAdministration && (
          <>
            <p className='text-xs text-gray-500/80 dark:text-gray-400 tracking-widest mt-8 mb-2 uppercase'>Administration</p>
            <Link href="/approvals" className={navLinkClass('/approvals')} title="Approvals">
              <CheckSquare size={20} />
              <span>Approvals</span>
            </Link>
            <Link href="/approved-bookings" className={navLinkClass('/approved-bookings')} title="Approved Bookings">
              <CheckSquare size={20} />
              <span>Approved Bookings</span>
            </Link>
          </>
        )}

        {canSeeAnalytics && (
          <Link href="/analytics" className={navLinkClass('/analytics')} title="Analytics">
            <BarChart2 size={20} />
            <span>Analytics</span>
          </Link>
        )}

        {canSeeClubsDirectory && !isAdmin && (
          <>
            <p className='text-xs text-gray-500/80 dark:text-gray-400 tracking-widest mt-8 mb-2 uppercase'>Directory</p>
            <Link href="/clubs-directory" className={navLinkClass('/clubs-directory')} title="Clubs Directory">
              <Building2 size={20} />
              <span>Clubs Directory</span>
            </Link>
          </>
        )}

        {/* Admin-only management links */}
        {isAdmin && (
          <>
            <p className='text-xs text-gray-500/80 dark:text-gray-400 tracking-widest mt-8 mb-2 uppercase'>Manage</p>
            <Link href="/admin/users" className={navLinkClass('/admin/users')} title="User Management">
              <Users size={20} />
              <span>Users</span>
            </Link>
            <Link href="/admin/venues" className={navLinkClass('/admin/venues')} title="Venue Management">
              <Building2 size={20} />
              <span>Venues</span>
            </Link>
            <Link href="/admin/clubs" className={navLinkClass('/admin/clubs')} title="Club Management">
              <Shield size={20} />
              <span>Clubs</span>
            </Link>
            <Link href="/admin/important-messages" className={navLinkClass('/admin/important-messages')} title="Important Messages">
              <AlertOctagon size={20} />
              <span>Important Messages</span>
            </Link>
          </>
        )}

      </nav>

      {/* User Section */}
      <div className="p-4 space-y-4">
        {user && (
          <>
            <button
              onClick={() => setShowProfile(true)}
              className="group w-full flex items-center gap-4 p-4 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-700 hover:border-gray-300 dark:hover:border-gray-600 transition-colors cursor-pointer text-left"
            >
              <div className="relative">
                <img
                  src={getUserAvatarUrl(user)}
                  alt="User"
                  width={44}
                  height={44}
                  className="rounded-full w-11 h-11 flex-shrink-0"
                />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">{user.first_name} {user.last_name}</p>
                {user.role && (
                  <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{getRoleName(user.role)}</p>
                )}
              </div>
            </button>

            <button
              onClick={handleLogout}
              className="w-full hover:cursor-pointer border-gray-200 dark:border-gray-700 mt-4 flex items-center justify-center gap-2 py-2.5 text-gray-600 dark:text-gray-400 hover:text-red-600 bg-gray-50 dark:bg-gray-800 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-lg transition-all duration-200 active:scale-[0.98] font-medium text-sm border hover:border-red-100 dark:hover:border-red-900/30"
            >
              <LogOut size={16} />
              Log Out
            </button>
          </>
        )}
      </div>
    </aside>
      {showProfile && user && <ProfileModal user={user} onClose={() => setShowProfile(false)} />}
    </>
  );
};
