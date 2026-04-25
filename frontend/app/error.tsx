'use client';

import Link from 'next/link';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="relative min-h-screen bg-white dark:bg-gray-950 flex flex-col items-center justify-center p-6 text-neutral-900 dark:text-white overflow-hidden">
      {/* Subtle Background Pattern: "Danger" red theme */}
      <div 
        className="absolute inset-0 opacity-[0.03]" 
        style={{
          backgroundImage: `radial-gradient(#dc2626 1px, transparent 1px)`,
          backgroundSize: '40px 40px'
        }}
      />
      
      {/* Decorative Blobs: Warm red/orange hues */}
      <div className="absolute top-0 right-0 -mr-20 -mt-20 w-96 h-96 bg-red-100 dark:bg-red-900/30 rounded-full mix-blend-multiply filter blur-3xl opacity-30" />
      <div className="absolute bottom-0 left-0 -ml-20 -mb-20 w-96 h-96 bg-orange-100 dark:bg-orange-900/30 rounded-full mix-blend-multiply filter blur-3xl opacity-30" />

      <div className="relative z-10 text-center space-y-6 max-w-lg w-full">
        {/* Error Icon / Heading */}
        <div className="space-y-2">
          <h1 className="text-5xl font-extrabold text-red-500 tracking-tight">Oops!</h1>
          <p className="text-xl font-medium text-neutral-900 dark:text-white">Something went wrong.</p>
        </div>
        
        <p className="text-neutral-500 dark:text-gray-400">
          An unexpected error occurred while processing your request. Our team has been notified.
        </p>

        {/* Technical Details (Retained exactly as requested) */}
        {error.message && (
          <details className="text-left bg-neutral-50 dark:bg-gray-900 border border-neutral-200 dark:border-gray-700 rounded-xl p-4 w-full">
            <summary className="cursor-pointer font-semibold text-neutral-700 dark:text-gray-200 text-sm hover:text-red-600 transition-colors">
              View Error Details
            </summary>
            <pre className="mt-3 text-[11px] text-red-600 dark:text-red-300 whitespace-pre-wrap break-words font-mono bg-white dark:bg-gray-950 p-3 rounded-lg border border-red-100 dark:border-red-900/30 max-h-32 overflow-auto">
              {error.message}
            </pre>
          </details>
        )}

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row gap-3 justify-center pt-4">
          <button
            onClick={() => reset()}
            className="px-6 py-3 bg-red-500 text-white rounded-xl hover:bg-red-600 transition-all font-medium shadow-lg shadow-red-100"
          >
            Try Again
          </button>
          <Link
            href="/dashboard"
            className="px-6 py-3 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white rounded-xl hover:bg-neutral-50 dark:hover:bg-gray-800 transition-all font-medium"
          >
            Back to Home
          </Link>
        </div>

        {/* Footer Info */}
        <div className="pt-8 text-[10px] text-neutral-400 dark:text-gray-500 uppercase tracking-widest border-t border-neutral-100 dark:border-neutral-800">
          Ref ID: {error.digest || 'N/A'}
        </div>
      </div>
    </div>
  );
}