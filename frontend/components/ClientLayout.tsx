'use client';

import { Sidebar } from './Sidebar';
import { MobileMenu } from './MobileMenu';
import { useAuth } from '@/hooks/useAuth';
import { usePathname } from 'next/navigation';

export function ClientLayout({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth();
  const pathname = usePathname();

  // Don't show sidebar on login page
  const showSidebar = isAuthenticated && pathname !== '/login';

  return (
    <div className="flex min-h-screen">
      {showSidebar && <Sidebar />}
      {showSidebar && <MobileMenu />}
      <main className={`flex-1 w-full transition-all duration-300 ${showSidebar ? 'md:ml-64 ml-0' : ''} md:pt-0 pt-16`}>
        {children}
      </main>
    </div>
  );
}
