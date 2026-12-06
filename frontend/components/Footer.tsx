'use client';

import React from 'react';
import { usePathname } from 'next/navigation';

export const Footer: React.FC = () => {
  const pathname = usePathname();

  // Completely isolate worker check-in and login screens
  if (pathname?.startsWith('/checkin') || pathname === '/login') {
    return null;
  }
  return (
          <footer className="border-t border-[#e3e8ee] bg-white py-4 mt-auto">
            <div className="max-w-7xl mx-auto px-4 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-2">
              <p className="text-[12px] text-[#697386]">
                © {new Date().getFullYear()} Averox AI. Construction Workforce OS.
              </p>
            </div>
          </footer>
          );
};
