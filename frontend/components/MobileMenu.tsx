'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { useRouter } from 'next/navigation';
import {
  Building2, CalendarCheck, CalendarPlus, Calendar, House, LogOut,
  BookPlus, BookOpen, BarChart2, CheckSquare,
  Users, Shield, Menu, X, FileText, AlertOctagon
} from 'lucide-react';
import Image from 'next/image';
import { getUserAvatarUrl } from '@/lib/avatarUtils';
import { ProfileModal } from './ProfileModal';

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

export const MobileMenu: React.FC = () => {
  const { user, logout, isAuthenticated } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [showProfile, setShowProfile] = useState(false);

  const roleName = getRoleName(user?.role);
  const isAdmin = roleName === 'Admin';
  const isStudentWelfare = roleName === 'StudentWelfare';
  const canSeeAllBookings = ALL_BOOKINGS_ROLES.includes(roleName);
  const canSeeAnalytics = ANALYTICS_ROLES.includes(roleName);
  const hasApprovalsOnly = ['FacultyAdvisor', 'Administration', 'SecurityHead'].includes(roleName);

  const handleLogout = async () => {
    await logout();
    router.push('/login');
  };

  if (!isAuthenticated) return null;

  const isActive = (path: string) => pathname.startsWith(path);

  const navLinkClass = (path: string) =>
    `flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
      isActive(path)
        ? 'bg-blue-500 text-white'
        : 'text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800'
    }`;

  const handleNavClick = () => setIsOpen(false);

  return (
    <>
      {/* Mobile Header */}
      <div className="md:hidden fixed top-0 left-0 right-0 z-40 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700 h-16 flex items-center px-4 justify-between">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-200">
            <Building2 size={16} />
          </span>
          <div className="text-md font-semibold text-black dark:text-white tracking-tight">VenueNest</div>
        </div>
        <button
          onClick={() => setIsOpen(!isOpen)}
          className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-colors"
          aria-label="Toggle menu"
        >
          {isOpen ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {isOpen && (
        <>
          <div className="md:hidden fixed inset-0 top-16 z-30 bg-black/50" onClick={() => setIsOpen(false)} />
          <aside className="md:hidden fixed top-16 right-0 bottom-0 w-64 bg-white dark:bg-gray-900 border-r border-gray-200 dark:border-gray-700 z-40 overflow-y-auto flex flex-col">
            <nav className="flex-1 p-4 space-y-2">
              <p className='text-xs text-gray-500/80 dark:text-gray-400 tracking-widest mb-4 uppercase'>Overview</p>
              <Link href="/dashboard" className={navLinkClass('/dashboard')} onClick={handleNavClick}>
                <House size={20} />
                <span>Dashboard</span>
              </Link>
              <Link href="/venues" className={navLinkClass('/venues')} onClick={handleNavClick}>
                <Building2 size={20} />
                <span>Browse Venues</span>
              </Link>
              <Link href="/calendar" className={navLinkClass('/calendar')} onClick={handleNavClick}>
                <Calendar size={20} />
                <span>Calendar</span>
              </Link>

              {(canSeeAllBookings || hasApprovalsOnly) && (
                <Link href="/approvals" className={navLinkClass('/approvals')} onClick={handleNavClick}>
                  <CheckSquare size={20} />
                  <span>Approvals</span>
                </Link>
              )}

              {APPROVED_BY_ME_ROLES.includes(roleName) && (
                <Link href="/approved-by-me" className={navLinkClass('/approved-by-me')} onClick={handleNavClick}>
                  <CheckSquare size={20} />
                  <span>Approved by Me</span>
                </Link>
              )}

              {(isStudentWelfare || isAdmin) && (
                <Link href="/all-proposals" className={navLinkClass('/all-proposals')} onClick={handleNavClick}>
                  <FileText size={20} />
                  <span>All Proposals</span>
                </Link>
              )}

              <p className='text-xs text-gray-500/80 dark:text-gray-400 tracking-widest mt-8 mb-2 uppercase'>Bookings</p>
              <Link href="/proposals" className={navLinkClass('/proposals')} onClick={handleNavClick}>
                <BookPlus size={20} />
                <span>Create Proposal</span>
              </Link>
              <Link href="/bookings" className={navLinkClass('/bookings')} onClick={handleNavClick}>
                <CalendarPlus size={20} />
                <span>Create Booking</span>
              </Link>
              <Link href="/my-bookings" className={navLinkClass('/my-bookings')} onClick={handleNavClick}>
                <CalendarCheck size={20} />
                <span>My Bookings</span>
              </Link>
              {APPROVED_BOOKINGS_ROLES.includes(roleName) && (
                <Link href="/approved-bookings" className={navLinkClass('/approved-bookings')} onClick={handleNavClick}>
                  <CheckSquare size={20} />
                  <span>Approved Bookings</span>
                </Link>
              )}

              {canSeeAllBookings && (
                <>
                  <p className='text-xs text-gray-500/80 dark:text-gray-400 tracking-widest mt-8 mb-2 uppercase'>Administration</p>
                  <Link href="/all-bookings" className={navLinkClass('/all-bookings')} onClick={handleNavClick}>
                    <BookOpen size={20} />
                    <span>All Bookings</span>
                  </Link>
                  <Link href="/approvals" className={navLinkClass('/approvals')} onClick={handleNavClick}>
                    <CheckSquare size={20} />
                    <span>Approvals</span>
                  </Link>
                </>
              )}

              {APPROVE_BOOKINGS_ROLES.includes(roleName) && !canSeeAllBookings && (
                <>
                  <p className='text-xs text-gray-500/80 dark:text-gray-400 tracking-widest mt-8 mb-2 uppercase'>Approvals</p>
                  <Link href="/approvals" className={navLinkClass('/approvals')} onClick={handleNavClick}>
                    <CheckSquare size={20} />
                    <span>Approvals</span>
                  </Link>
                </>
              )}

              {canSeeAnalytics && (
                <Link href="/analytics" className={navLinkClass('/analytics')} onClick={handleNavClick}>
                  <BarChart2 size={20} />
                  <span>Analytics</span>
                </Link>
              )}

              {isAdmin && (
                <>
                  <p className='text-xs text-gray-500/80 tracking-widest mt-8 mb-2 uppercase'>Manage</p>
                  <Link href="/admin/users" className={navLinkClass('/admin/users')} onClick={handleNavClick}>
                    <Users size={20} />
                    <span>Users</span>
                  </Link>
                  <Link href="/admin/venues" className={navLinkClass('/admin/venues')} onClick={handleNavClick}>
                    <Building2 size={20} />
                    <span>Venues</span>
                  </Link>
                  <Link href="/admin/clubs" className={navLinkClass('/admin/clubs')} onClick={handleNavClick}>
                    <Shield size={20} />
                    <span>Clubs</span>
                  </Link>
                  <Link href="/admin/important-messages" className={navLinkClass('/admin/important-messages')} onClick={handleNavClick}>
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
                    onClick={() => { setShowProfile(true); setIsOpen(false); }}
                    className="w-full flex items-center gap-3 p-3 bg-gray-50 border border-gray-200 rounded-lg hover:bg-gray-100 hover:border-gray-300 transition-colors cursor-pointer text-left"
                  >
                    <Image
                      src={getUserAvatarUrl(user)}
                      alt="User"
                      width={40}
                      height={40}
                      className="rounded-full w-10 h-10 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-gray-900 truncate">{user.first_name} {user.last_name}</p>
                      {user.role && (
                        <p className="text-xs text-gray-500 truncate">{getRoleName(user.role)}</p>
                      )}
                    </div>
                  </button>
                  <button
                    onClick={() => { handleLogout(); setIsOpen(false); }}
                    className="w-full hover:cursor-pointer border-gray-200 flex items-center justify-center gap-2 py-2 text-gray-600 hover:text-red-600 bg-gray-50 hover:bg-red-50 rounded-lg transition-all duration-200 active:scale-[0.98] font-medium text-sm border hover:border-red-100"
                  >
                    <LogOut size={16} />
                    Log Out
                  </button>
                </>
              )}
            </div>
          </aside>
        </>
      )}
      {showProfile && user && <ProfileModal user={user} onClose={() => setShowProfile(false)} />}
    </>
  );
};
