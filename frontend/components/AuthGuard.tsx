'use client';

import React, { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { HardHat } from 'lucide-react';

interface AuthGuardProps {
  children: React.ReactNode;
}

export const AuthGuard: React.FC<AuthGuardProps> = ({ children }) => {
  const { user, loading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const isPublicRoute =
    pathname === '/login' ||
    pathname?.startsWith('/checkin') ||
    pathname?.startsWith('/api/');

  useEffect(() => {
    if (!loading && !user && !isPublicRoute) {
      router.replace('/login');
    }
  }, [user, loading, isPublicRoute, router]);

  // Public routes (login and worker QR check-in) are always accessible immediately
  if (isPublicRoute) {
    return <>{children}</>;
  }

  // Loading state while verifying Firebase Auth session
  if (loading) {
    return (
      <div className="flex-1 min-h-[70vh] flex flex-col items-center justify-center p-6 space-y-3 bg-white">
        <div className="w-9 h-9 rounded-md bg-[#1a1f36] flex items-center justify-center text-white">
          <HardHat className="w-5 h-5" />
        </div>
        <div className="text-center space-y-1">
          <p className="text-[14px] font-semibold text-[#1a1f36] tracking-tight">Averox AI</p>
          <p className="text-[12.5px] text-[#697386]">Verifying session...</p>
        </div>
      </div>
    );
  }

  // If unauthenticated on protected route, show nothing while redirecting
  if (!user) {
    return null;
  }

  return <>{children}</>;
};
