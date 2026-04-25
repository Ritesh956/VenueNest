'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { AxiosError } from 'axios';
// Added Eye and EyeOff icons
import { Lock, User, ArrowRight, Eye, EyeOff, Building2 } from 'lucide-react';

export default function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false); // New state for visibility
  const [isLoading, setIsLoading] = useState(false);
  const { login } = useAuth();
  const { addToast } = useToast();
  const router = useRouter();

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      await login(username, password);
      router.push('/dashboard');
    } catch (err) {
      const errorMsg = (err as AxiosError<{ detail?: string }>).response?.data?.detail || 'Login failed.';
      addToast('error', 'Access Denied', errorMsg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-neutral-50 dark:bg-gray-950 px-6">
      <div className="max-w-5xl w-full bg-white dark:bg-gray-900 rounded-3xl shadow-2xl overflow-hidden flex min-h-[600px]">
        {/* Left Side: Brand/Visual */}
        <div className="hidden lg:flex w-1/2 bg-blue-600 p-12 flex-col justify-between text-white">
          <div>
            <span className="mb-5 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15 text-white ring-1 ring-white/25">
              <Building2 size={28} />
            </span>
            <h1 className="text-4xl font-bold leading-tight">Manage Your<br />Campus Venues.</h1>
            <p className="mt-4 text-blue-100 max-w-sm">The central hub for booking, proposal management, and scheduling for all student organizations.</p>
          </div>
          <div className="space-y-0">
            <p className="text-2xl font-medium">VenueNest</p>
            <p className="text-sm font-medium opacity-80">Platform Team</p>
          </div>
        </div>

        {/* Right Side: Form */}
        <div className="w-full lg:w-1/2 p-8 md:p-16 flex flex-col justify-center">
          <div className="max-w-sm w-full mx-auto">
            <h2 className="text-2xl font-bold text-neutral-900 dark:text-white mb-2">Welcome back</h2>
            <p className="text-neutral-500 dark:text-gray-400 mb-8">Please enter your details to sign in.</p>

            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="relative flex items-center">
  <User className="absolute left-3 text-neutral-400 dark:text-gray-500 pointer-events-none" size={18} />
  <input
    type="text"
    value={username}
    onChange={(e) => setUsername(e.target.value)}
    placeholder="Username"
    className="w-full pl-10 pr-4 py-3 bg-neutral-50 dark:bg-gray-800 border border-neutral-200 dark:border-gray-700 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all text-neutral-900 dark:text-gray-100"
    required
  />
</div>

<div className="relative flex items-center">
  <Lock className="absolute left-3 text-neutral-400 dark:text-gray-500 pointer-events-none" size={18} />
  <input
    type={showPassword ? 'text' : 'password'}
    value={password}
    onChange={(e) => setPassword(e.target.value)}
    placeholder="Password"
    className="w-full pl-10 pr-12 py-3 bg-neutral-50 dark:bg-gray-800 border border-neutral-200 dark:border-gray-700 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all text-neutral-900 dark:text-gray-100"
    required
  />
  <button
    type="button"
    onClick={() => setShowPassword(!showPassword)}
    className="absolute right-3 p-1 text-neutral-400 hover:text-neutral-600 dark:hover:text-gray-200 focus:outline-none transition-colors"
  >
    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
  </button>
</div>

              <button
                type="submit"
                disabled={isLoading}
                className="hover:cursor-pointer w-full bg-neutral-900 text-white font-bold py-3 rounded-xl hover:bg-neutral-800 transition-all flex items-center justify-center gap-2"
              >
                {isLoading ? 'Authenticating...' : 'Sign In'}
                {!isLoading && <ArrowRight size={18} />}
              </button>
            </form>

          </div>
        </div>
      </div>
    </div>
  );
}