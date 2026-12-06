'use client';

import React, { useState, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  CalendarCheck,
  IndianRupee,
  Building2,
  Users,
  Store,
  UserCheck,
  User,
  Activity,
  MoreHorizontal,
  X,
  ChevronRight,
  HardHat,
  ClipboardList,
  Megaphone,
} from 'lucide-react';

interface NavItem {
  href: string;
  label: string;
  icon: any;
  desc?: string;
}

export const MobileNav: React.FC = () => {
  const pathname = usePathname();
  const [showMoreMenu, setShowMoreMenu] = useState<boolean>(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Completely isolate worker check-in and login screens
  if (pathname?.startsWith('/checkin') || pathname === '/login') {
    return null;
  }

  const primaryItems: NavItem[] = [
    { href: '/dashboard', label: 'Home', icon: LayoutDashboard },
    { href: '/attendance', label: 'Attendance', icon: CalendarCheck },
    { href: '/payments', label: 'Khata', icon: IndianRupee },
    { href: '/tasks', label: 'Tasks', icon: ClipboardList, desc: 'Work tasks & WhatsApp labour dispatch' },
    { href: '/sites', label: 'Sites', icon: Building2 },
    { href: '/workers', label: 'Workers', icon: Users },
  ];

  const secondaryItems: NavItem[] = [
    { href: '/broadcast', label: 'Broadcast', icon: Megaphone, desc: '1-Click WhatsApp announcements & notices' },
    { href: '/vendors', label: 'Vendors', icon: Store, desc: 'Material suppliers & payment ledger' },
    { href: '/supervisors', label: 'Supervisors', icon: UserCheck, desc: 'Manage site supervisors & WhatsApp' },
    { href: '/profile', label: 'My Profile', icon: User, desc: 'Registered contractor profile & settings' },
    { href: '/test-whatsapp', label: 'AI Diagnostics', icon: Activity, desc: 'WhatsApp API & webhook tester' },
  ];

  const allItems = [...primaryItems, ...secondaryItems];

  const isSecondaryActive = secondaryItems.some(
    (item) => pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href))
  );

  return (
    <>
      {/* Slide-Up "More Menu" Drawer for Mobile */}
      {showMoreMenu && (
              <div className="fixed inset-0 z-50 flex flex-col justify-end bg-[#1a1f36]/40 backdrop-blur-[2px]">
                <div className="bg-white border-t border-[#e3e8ee] rounded-t-xl p-5 space-y-4 shadow-xl max-h-[85vh] overflow-y-auto">
                  <div className="flex items-center justify-between border-b border-[#e3e8ee] pb-3">
                    <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-md bg-[#1a1f36] flex items-center justify-center text-white">
                          <HardHat className="w-4 h-4" />
                        </div>
                        <span className="font-semibold text-[14px] text-[#1a1f36]">Navigation</span>
                      </div>
                      <button
                        onClick={() => setShowMoreMenu(false)}
                        className="p-1.5 rounded-md text-[#697386] hover:text-[#1a1f36] hover:bg-[#f7f9fc]"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                      <div className="grid grid-cols-1 gap-1.5 py-1">
                  {allItems.map((item) => {
                    const Icon = item.icon;
                    const isActive =
                      pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href));
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setShowMoreMenu(false)}
                        className={`flex items-center justify-between px-3 py-2.5 rounded-md transition-colors ${isActive
                          ? 'bg-[#f7f9fc] text-[#635bff] font-medium border border-[#e3e8ee]'
                          : 'text-[#3c4257] hover:bg-[#f7f9fc] hover:text-[#1a1f36]'
                          }`}
                      >
                        <div className="flex items-center gap-3">
                          <Icon className={`w-4 h-4 ${isActive ? 'text-[#635bff]' : 'text-[#697386]'}`} />
                          <div>
                            <p className="text-[13px] font-medium">{item.label}</p>
                            {item.desc && <p className="text-[11px] text-[#697386]">{item.desc}</p>}
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[#8792a2]" />
                      </Link>
                    );
                  })}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation Bar */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-[#e3e8ee] px-2 py-1.5">
        <div className="max-w-lg mx-auto flex items-center justify-between gap-1">
          {/* Scrollable Main Items */}
          <div
            ref={scrollRef}
            className="flex-1 flex items-center gap-1 overflow-x-auto py-0.5 px-1 scroll-smooth"
            style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
          >
            {allItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                            className = {`flex flex-col items-center justify-center gap-1 min-w-[60px] px-2 py-1 rounded-md transition-colors flex-shrink-0 ${isActive
                                  ? 'text-[#635bff] bg-[#f7f9fc] font-medium'
                                  : 'text-[#697386] hover:text-[#1a1f36]'
                              }`
                          }
                >
                  <Icon className="w-4 h-4" />
                  <span className="text-[10px] whitespace-nowrap">{item.label}</span>
                </Link>
                      );
            })}
                    </div>

          {/* Quick "More" Trigger Button */}
          <button
            onClick={() => setShowMoreMenu(true)}
            className={`flex flex-col items-center justify-center gap-1 min-w-[52px] px-2 py-1 rounded-md transition-colors flex-shrink-0 ${showMoreMenu || isSecondaryActive
              ? 'text-[#635bff] font-medium'
              : 'text-[#697386] hover:text-[#1a1f36]'
              }`}
            title="More Options"
          >
            <MoreHorizontal className="w-4 h-4" />
            <span className="text-[10px]">More</span>
          </button>
        </div>
      </nav>
    </>
  );
};
