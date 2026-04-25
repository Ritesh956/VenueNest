'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';

export default function NotFound() {
  const router = useRouter();

  return (
    <div className="min-h-screen bg-white dark:bg-gray-950 flex flex-col items-center justify-center p-6 text-neutral-900 dark:text-white">
      {/* Decorative Blob */}
      <div className="absolute top-0 right-0 -mr-20 -mt-20 w-96 h-96 bg-blue-100 dark:bg-blue-900/30 rounded-full mix-blend-multiply filter blur-3xl opacity-50" />
      <div className="absolute bottom-0 left-0 -ml-20 -mb-20 w-96 h-96 bg-indigo-100 dark:bg-indigo-900/30 rounded-full mix-blend-multiply filter blur-3xl opacity-50" />

      <div className="relative z-10 text-center space-y-6 max-w-md">
        {/* Number Display */}
        <h1 className="text-[120px] font-extrabold text-neutral-900 dark:text-white leading-none tracking-tight">
          404
        </h1>
        
        {/* Message */}
        <div className="space-y-2">
          <h2 className="text-2xl font-bold">Oops! You&apos;re lost.</h2>
          <p className="text-neutral-500 dark:text-gray-400">
            The page you&apos;re looking for seems to have wandered off. Let&apos;s get you back on track.
          </p>
        </div>

        {/* Buttons */}
        <div className="flex flex-col sm:flex-row gap-3 justify-center pt-4">
          <button
            onClick={() => router.back()}
            className="px-6 py-3 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white rounded-xl hover:bg-neutral-50 dark:hover:bg-gray-800 transition-all font-medium"
          >
            Go Back
          </button>
          <Link
            href="/dashboard"
            className="px-6 py-3 bg-neutral-900 text-white rounded-xl hover:bg-neutral-800 transition-all font-medium"
          >
            Return Home
          </Link>
        </div>
      </div>
    </div>
  );
}