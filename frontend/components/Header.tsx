'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  HardHat,
  LayoutDashboard,
  CalendarCheck,
  Building2,
  Users,
  UserCheck,
  Activity,
  Bell,
  LogOut,
  ChevronDown,
  IndianRupee,
  Store,
  User,
  ClipboardList,
  Megaphone,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { AuthService } from '@/services/auth.service';

export const Header: React.FC = () => {
  const pathname = usePathname();
  const { userProfile } = useAuth();

  // Completely isolate worker check-in and login screens from any navigation/header
  if (pathname?.startsWith('/checkin') || pathname === '/login') {
    return null;
  }

  const primaryLinks = [
    { href: '/dashboard', label: 'Contractor Home', icon: LayoutDashboard },
    { href: '/attendance', label: 'Attendance', icon: CalendarCheck },
    { href: '/payments', label: 'Khata / Payments', icon: IndianRupee },
    { href: '/tasks', label: 'Tasks', icon: ClipboardList },
    { href: '/broadcast', label: 'Broadcast', icon: Megaphone },
    { href: '/sites', label: 'Sites', icon: Building2 },
    { href: '/workers', label: 'Workers', icon: Users },
    { href: '/vendors', label: 'Vendors', icon: Store },
  ];

  const secondaryLinks = [
    { href: '/supervisors', label: 'Supervisors', icon: UserCheck },
    { href: '/test-whatsapp', label: 'AI Diagnostics', icon: Activity },
    { href: '/profile', label: 'Profile', icon: User },
  ];

  const isLinkActive = (href: string) =>
    pathname === href || (href !== '/dashboard' && pathname?.startsWith(href));

  return (
    <aside className="hidden md:flex md:flex-col md:w-60 shrink-0 bg-[#f7f9fc] border-r border-[#e3e8ee] sticky top-0 self-start h-screen z-30 select-none">
      {/* Brand / Workspace Switcher Header */}
      <div className="h-14 px-4 flex items-center justify-between">
        <Link href="/dashboard" className="flex items-center gap-2.5 min-w-0 group">
          <div className="w-7 h-7 rounded-md bg-[#1a1f36] flex items-center justify-center text-white shrink-0">
            <HardHat className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <span className="font-semibold text-[14px] tracking-tight text-[#1a1f36] block truncate">
              {userProfile?.organizationName || 'Averox AI'}
            </span>
          </div>
        </Link>
      </div>

      {/* Primary Navigation */}
      <nav className="flex-1 px-3 py-3 space-y-6 overflow-y-auto">
        <div className="space-y-0.5">
          {primaryLinks.map((link) => {
            const Icon = link.icon;
            const active = isLinkActive(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-[13.5px] font-medium transition-colors ${active
                    ? 'text-[#635bff] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04)] border border-[#e3e8ee]'
                    : 'text-[#3c4257] hover:bg-[#edf1f7] hover:text-[#1a1f36]'
                  }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${active ? 'text-[#635bff]' : 'text-[#697386]'
                    }`}
                />
                <span className="truncate">{link.label}</span>
              </Link>
            );
          })}
        </div>

        {/* Secondary System Navigation Group */}
        <div className="pt-4 border-t border-[#e3e8ee] space-y-0.5">
          {secondaryLinks.map((link) => {
            const Icon = link.icon;
            const active = isLinkActive(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-[13.5px] font-medium transition-colors ${active
                    ? 'text-[#635bff] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04)] border border-[#e3e8ee]'
                    : 'text-[#3c4257] hover:bg-[#edf1f7] hover:text-[#1a1f36]'
                  }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${active ? 'text-[#635bff]' : 'text-[#697386]'
                    }`}
                />
                <span className="truncate">{link.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Subtle Bottom Workspace Status */}
      <div className="px-4 py-3 border-t border-[#e3e8ee]">
        <div className="flex items-center gap-2 text-[12px] text-[#697386]">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
          <span className="truncate font-medium">Averox Workforce OS</span>
        </div>
      </div>
    </aside>
  );
};

export const TopBar: React.FC = () => {
  const pathname = usePathname();
  const router = useRouter();
  const { user, userProfile } = useAuth();
  const [showProfileDropdown, setShowProfileDropdown] = useState<boolean>(false);

  if (pathname?.startsWith('/checkin') || pathname === '/login') {
    return null;
  }

  const handleLogout = async () => {
    try {
      await AuthService.logout();
      setShowProfileDropdown(false);
      router.replace('/login');
    } catch (err) {
      console.error('Logout error:', err);
    }
  };

  const userInitials = user?.displayName
    ? user.displayName.slice(0, 2).toUpperCase()
    : user?.email
      ? user.email.slice(0, 2).toUpperCase()
      : 'CA';

  return (
            <header className="h-14 bg-white border-b border-[#e3e8ee] sticky top-0 z-40 px-4 sm:px-8 flex items-center justify-between shrink-0">
              {/* Left: Mobile Brand + Desktop Workspace Context */}
              <div className="flex items-center gap-3 min-w-0">
                <Link href="/dashboard" className="flex md:hidden items-center gap-2 min-w-0">
                  <div className="w-7 h-7 rounded-md bg-[#1a1f36] flex items-center justify-center text-white shrink-0">
                    <HardHat className="w-4 h-4" />
                  </div>
                  <span className="font-semibold text-[14px] text-[#1a1f36] truncate">
                    {userProfile?.organizationName || 'Averox AI'}
                  </span>
                </Link>

                    <div className="hidden md:flex items-center gap-2 text-[12.5px] text-[#697386]">
                      <span className="font-medium text-[#3c4257]">
                        {userProfile?.organizationName || 'Averox AI'}
                      </span>
                      <span className="text-[#cbd5e1]">/</span>
                      <span className="inline-flex items-center gap-1.5 text-[#697386]">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        <span>Live</span>
                      </span>
                    </div>
                  </div>

                  {/* Right: Utility Icons & Account Menu */}
                  <div className="flex items-center gap-2">
                    <Link
                      href="/broadcast"
                      className="p-1.5 rounded-md text-[#697386] hover:text-[#1a1f36] hover:bg-[#f7f9fc] transition-colors relative"
                      title="Broadcast & Notifications"
                    >
                      <Bell className="w-4 h-4" />
                    </Link>

                    <div className="relative">
                      <button
                        onClick={() => setShowProfileDropdown((prev) => !prev)}
                        className="flex items-center gap-2 pl-1.5 pr-2 py-1 rounded-md hover:bg-[#f7f9fc] transition-colors border border-transparent hover:border-[#e3e8ee]"
                      >
                        <div className="w-7 h-7 rounded-full bg-[#635bff] flex items-center justify-center font-medium text-[11px] text-white">
                          {userInitials}
                        </div>
                        <span className="hidden sm:inline text-[13px] font-medium text-[#3c4257] max-w-[140px] truncate">
                          {userProfile?.displayName || user?.displayName || 'Account'}
                        </span>
                        <ChevronDown className="w-3.5 h-3.5 text-[#8792a2] hidden sm:block" />
                      </button>

                            {showProfileDropdown && (
                              <>
                                <div
                                  className="fixed inset-0 z-40 bg-transparent"
                                  onClick={() => setShowProfileDropdown(false)}
                                />
                                <div className="absolute right-0 mt-1.5 w-60 bg-white border border-[#e3e8ee] rounded-lg p-1.5 shadow-[0_10px_25px_rgba(60,66,87,0.12),0_4px_10px_rgba(0,0,0,0.05)] space-y-1 text-[13px] z-50">
                                  <div className="px-2.5 py-2 border-b border-[#e3e8ee]">
                                    <p className="font-semibold text-[#1a1f36] truncate">
                                      {userProfile?.displayName || user?.displayName || 'Contractor Admin'}
                                    </p>
                                    <p className="text-[12px] text-[#697386] truncate">{user?.email || 'admin@contractor.ai'}</p>
                                    <p className="mt-1 text-[11px] font-medium text-[#4f566b] truncate">
                                      {userProfile?.organizationName || 'Organization'}
                                    </p>
                                  </div>

                <div className="pt-0.5 space-y-0.5">
                                      <Link
                                        href="/profile"
                                        onClick={() => setShowProfileDropdown(false)}
                                        className="flex items-center gap-2 px-2.5 py-1.5 rounded-md text-[#3c4257] hover:bg-[#f7f9fc] hover:text-[#1a1f36] font-medium transition-colors"
                  >
                                        <User className="w-4 h-4 text-[#697386]" />
                                        <span>My Registered Profile</span>
                                      </Link>

                          <button
                            onClick={handleLogout}
                            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-rose-600 hover:bg-rose-50 font-medium transition-colors"
                          >
                            <LogOut className="w-4 h-4" />
                            <span>Sign Out</span>
                          </button>
                      </div>
                    </div>
                  </>
          )}
                </div>
              </div>
            </header>
            );
};
