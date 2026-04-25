'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  X, Mail, Shield, Hash, CheckCircle, UserRound,
  KeyRound, Eye, EyeOff, ChevronDown, ChevronUp, Loader2,
} from 'lucide-react';
import { User } from '@/context/AuthContext';
import { getUserAvatarUrl } from '@/lib/avatarUtils';
import { axiosInstance } from '@/lib/axios';
import { useAuth } from '@/hooks/useAuth';

function getRoleName(role: unknown): string {
  if (!role) return '';
  if (typeof role === 'string') return role;
  if (typeof role === 'object' && role !== null && 'name' in role) return (role as { name: string }).name;
  return '';
}

interface ProfileModalProps {
  user: User;
  onClose: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({ user, onClose }) => {
  const { fetchMe } = useAuth();
  const roleName = getRoleName(user.role);
  const isActive = user.is_active as boolean | undefined;
  const registrationId = user.registration_id as string | undefined;

  // Change password form state
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [pwLoading, setPwLoading] = useState(false);
  const [pwError, setPwError] = useState('');
  const [pwSuccess, setPwSuccess] = useState('');
  const [selectedProfileImage, setSelectedProfileImage] = useState<File | null>(null);
  const [removeProfileImage, setRemoveProfileImage] = useState(false);
  const [profilePreviewUrl, setProfilePreviewUrl] = useState('');
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileSuccess, setProfileSuccess] = useState('');

  const router = useRouter();

  useEffect(() => {
    if (selectedProfileImage) {
      const objectUrl = URL.createObjectURL(selectedProfileImage);
      setProfilePreviewUrl(objectUrl);
      return () => URL.revokeObjectURL(objectUrl);
    }

    if (removeProfileImage) {
      setProfilePreviewUrl(getUserAvatarUrl({ ...user, profile_image: null }));
      return;
    }

    setProfilePreviewUrl(getUserAvatarUrl(user));
  }, [selectedProfileImage, removeProfileImage, user]);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError('');
    setPwSuccess('');

    if (newPassword.length < 6) {
      setPwError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('New passwords do not match.');
      return;
    }

    try {
      setPwLoading(true);
      await axiosInstance.post('/auth/change-password/', {
        current_password: currentPassword,
        new_password: newPassword,
      });
      setPwSuccess('Password changed. Redirecting to login…');
      setTimeout(() => {
        onClose();
        router.push('/login');
      }, 1500);
    } catch (err: unknown) {
      const error = err as { response?: { data?: { error?: string } } };
      setPwError(error?.response?.data?.error || 'Failed to change password.');
    } finally {
      setPwLoading(false);
    }
  };

  const togglePasswordForm = () => {
    setShowPasswordForm(v => !v);
    setPwError('');
    setPwSuccess('');
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
  };

  const handleProfileImageSave = async () => {
    setProfileError('');
    setProfileSuccess('');

    if (!selectedProfileImage && !removeProfileImage) {
      setProfileSuccess('No profile picture changes to save.');
      return;
    }

    const form = new FormData();
    if (selectedProfileImage) {
      form.append('profile_image', selectedProfileImage);
    }
    if (removeProfileImage) {
      form.append('remove_profile_image', 'true');
    }

    try {
      setProfileLoading(true);
      await axiosInstance.put('/auth/profile/', form);
      await fetchMe();
      setSelectedProfileImage(null);
      setRemoveProfileImage(false);
      setProfileSuccess('Profile picture updated successfully.');
    } catch (err: unknown) {
      const error = err as { response?: { data?: { error?: string; profile_image?: string[] } } };
      setProfileError(
        error?.response?.data?.error ||
        error?.response?.data?.profile_image?.[0] ||
        'Failed to update profile picture.'
      );
    } finally {
      setProfileLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-100 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />

      {/* Modal */}
      <div className="relative bg-white dark:bg-gray-900 rounded-2xl shadow-2xl w-full max-w-sm overflow-y-auto max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-gray-700">
          <h2 className="text-base font-semibold text-gray-900 dark:text-white">My Profile</h2>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gray-700 dark:hover:text-gray-200 transition-colors"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        {/* Avatar + Name */}
        <div className="flex flex-col items-center gap-3 px-6 py-6 bg-gray-50 dark:bg-gray-800">
          <img
            src={profilePreviewUrl}
            alt="Profile"
            className="rounded-full w-20 h-20 ring-4 ring-white dark:ring-gray-900 shadow-md object-cover"
          />
          <div className="text-center">
            <p className="text-lg font-semibold text-gray-900 dark:text-white">
              {user.first_name} {user.last_name}
            </p>
            <p className="text-sm text-gray-500 dark:text-gray-400">@{user.username}</p>
          </div>
          {roleName && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-blue-50 text-blue-700 text-xs font-medium rounded-full border border-blue-100">
              <Shield size={12} />
              {roleName}
            </span>
          )}
        </div>

        {/* Info rows */}
        <div className="px-6 py-4 space-y-3">
          <div className="p-3 bg-gray-50 dark:bg-gray-800 rounded-lg border border-gray-100 dark:border-gray-700 space-y-3">
            <div>
              <p className="text-xs text-gray-400 font-medium uppercase tracking-wide mb-2">Profile Picture</p>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files?.[0] || null;
                  setSelectedProfileImage(file);
                  if (file) {
                    setRemoveProfileImage(false);
                    setProfileSuccess('');
                    setProfileError('');
                  }
                }}
                disabled={profileLoading}
                className="block w-full text-xs text-gray-600 dark:text-gray-300 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
              <input
                type="checkbox"
                checked={removeProfileImage}
                onChange={(e) => {
                  setRemoveProfileImage(e.target.checked);
                  if (e.target.checked) {
                    setSelectedProfileImage(null);
                  }
                  setProfileSuccess('');
                  setProfileError('');
                }}
                disabled={profileLoading}
              />
              Remove current profile picture
            </label>
            {profileError && <p className="text-xs text-red-600">{profileError}</p>}
            {profileSuccess && <p className="text-xs text-emerald-600">{profileSuccess}</p>}
            <button
              type="button"
              onClick={handleProfileImageSave}
              disabled={profileLoading}
              className="w-full flex items-center justify-center gap-2 py-2.5 bg-gray-900 hover:bg-black disabled:bg-gray-400 text-white text-sm font-medium rounded-lg transition-colors"
            >
              {profileLoading && <Loader2 size={14} className="animate-spin" />}
              {profileLoading ? 'Saving…' : 'Save Profile Picture'}
            </button>
          </div>

          <div className="flex items-center gap-3 p-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
            <Mail size={16} className="text-gray-400 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs text-gray-400 font-medium uppercase tracking-wide">Email</p>
              <p className="text-sm text-gray-800 dark:text-gray-100 truncate">{user.email || '—'}</p>
            </div>
          </div>

          <div className="flex items-center gap-3 p-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
            <UserRound size={16} className="text-gray-400 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs text-gray-400 font-medium uppercase tracking-wide">Username</p>
              <p className="text-sm text-gray-800 dark:text-gray-100">{user.username}</p>
            </div>
          </div>

          {registrationId && (
            <div className="flex items-center gap-3 p-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
              <Hash size={16} className="text-gray-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs text-gray-400 font-medium uppercase tracking-wide">Registration ID</p>
                <p className="text-sm text-gray-800 dark:text-gray-100 truncate">{registrationId}</p>
              </div>
            </div>
          )}

          {isActive !== undefined && (
            <div className="flex items-center gap-3 p-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
              <CheckCircle size={16} className={isActive ? 'text-emerald-500 shrink-0' : 'text-red-400 shrink-0'} />
              <div>
                <p className="text-xs text-gray-400 font-medium uppercase tracking-wide">Account Status</p>
                <p className={`text-sm font-medium ${isActive ? 'text-emerald-600' : 'text-red-500'}`}>
                  {isActive ? 'Active' : 'Inactive'}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Change Password section */}
        <div className="px-6 pb-2">
          <button
            onClick={togglePasswordForm}
            className="w-full flex items-center justify-between px-4 py-3 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700 hover:border-gray-300 dark:hover:border-gray-600 transition-colors text-sm font-medium text-gray-700 dark:text-gray-200"
          >
            <span className="flex items-center gap-2">
              <KeyRound size={15} className="text-gray-500 dark:text-gray-400" />
              Change Password
            </span>
            {showPasswordForm ? <ChevronUp size={15} className="text-gray-400" /> : <ChevronDown size={15} className="text-gray-400" />}
          </button>

          {showPasswordForm && (
            <form onSubmit={handleChangePassword} className="mt-3 space-y-3">
              {/* Current password */}
              <div>
                <label className="block text-xs text-gray-500 dark:text-gray-400 font-medium mb-1">Current Password</label>
                <div className="relative">
                  <input
                    type={showCurrent ? 'text' : 'password'}
                    value={currentPassword}
                    onChange={e => setCurrentPassword(e.target.value)}
                    required
                    placeholder="Enter current password"
                    className="w-full pr-10 pl-3 py-2.5 text-sm border border-gray-200 dark:border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrent(v => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                    tabIndex={-1}
                  >
                    {showCurrent ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              {/* New password */}
              <div>
                <label className="block text-xs text-gray-500 dark:text-gray-400 font-medium mb-1">New Password</label>
                <div className="relative">
                  <input
                    type={showNew ? 'text' : 'password'}
                    value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                    required
                    placeholder="Min. 6 characters"
                    className="w-full pr-10 pl-3 py-2.5 text-sm border border-gray-200 dark:border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNew(v => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                    tabIndex={-1}
                  >
                    {showNew ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              {/* Confirm new password */}
              <div>
                <label className="block text-xs text-gray-500 dark:text-gray-400 font-medium mb-1">Confirm New Password</label>
                <div className="relative">
                  <input
                    type={showConfirm ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                    required
                    placeholder="Repeat new password"
                    className="w-full pr-10 pl-3 py-2.5 text-sm border border-gray-200 dark:border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm(v => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                    tabIndex={-1}
                  >
                    {showConfirm ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              {pwError && (
                <p className="text-xs text-red-600 dark:text-red-300 bg-red-50 dark:bg-red-950/20 border border-red-100 dark:border-red-900/30 rounded-lg px-3 py-2">{pwError}</p>
              )}
              {pwSuccess && (
                <p className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/30 rounded-lg px-3 py-2">{pwSuccess}</p>
              )}

              <button
                type="submit"
                disabled={pwLoading || !!pwSuccess}
                className="w-full flex items-center justify-center gap-2 py-2.5 bg-blue-500 hover:bg-blue-600 disabled:bg-blue-300 text-white text-sm font-medium rounded-lg transition-colors"
              >
                {pwLoading && <Loader2 size={14} className="animate-spin" />}
                {pwLoading ? 'Updating…' : 'Update Password'}
              </button>
            </form>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4">
          <p className="text-xs text-center text-gray-400 dark:text-gray-400">Profile images are stored using the configured media backend.</p>
        </div>
      </div>
    </div>
  );
};
