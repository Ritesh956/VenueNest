'use client';

import { NotificationBell } from '@/components/NotificationBell';
import { DarkModeToggle } from '@/components/DarkModeToggle';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({ title, subtitle, actions }) => {
  return (
    <header className="bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700 sticky top-0 z-30">
      <div className="px-4 md:px-6 py-3 h-16 flex items-center justify-between gap-2 sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-lg md:text-2xl text-gray-900 dark:text-white tracking-tight truncate">
            {title}
          </h1>
          {subtitle && (
            <p className="text-sm md:text-base text-gray-500 dark:text-gray-400 mt-1.5 font-medium">
              {subtitle}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 md:gap-4 flex-shrink-0">
          {actions && <div className="hidden sm:block">{actions}</div>}
          <div className="flex items-center gap-1">
            <NotificationBell />
            <DarkModeToggle />
          </div>
        </div>
      </div>
    </header>
  );
};