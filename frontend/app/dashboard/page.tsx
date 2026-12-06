'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  Users,
  Building2,
  CalendarCheck,
  RefreshCw,
  Activity,
  Briefcase,
  UserCheck,
  IndianRupee,
  ClipboardList,
  Megaphone,
} from 'lucide-react';
import { AttendanceService, type TodayDashboardSummary } from '@/services/attendance.service';
import { AttendanceSessionsService } from '@/services/attendanceSessions.service';
import { getTodayDateString } from '@/lib/formatters';
import type { AttendanceSession } from '@/types/attendance';

export default function DashboardPage() {
  const [summary, setSummary] = useState<TodayDashboardSummary | null>(null);
  const [recentSessions, setRecentSessions] = useState<AttendanceSession[]>([]);

  const [loading, setLoading] = useState<boolean>(true);

  const today = getTodayDateString();

  const loadDashboardData = useCallback(async () => {
    setLoading(true);
    try {
      const [sumData, sessionsData] = await Promise.all([
        AttendanceService.getTodayDashboardSummary(today),
        AttendanceSessionsService.getAttendanceSessions(today),
      ]);
      setSummary(sumData);
      setRecentSessions(sessionsData);
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
    } finally {
      setLoading(false);
    }
  }, [today]);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);



  const recommendedPills = [
    { label: 'Home', href: '/dashboard', icon: Briefcase, color: 'bg-blue-50 text-blue-600 border-blue-200' },
    { label: 'Attendance', href: '/attendance', icon: CalendarCheck, color: 'bg-emerald-50 text-emerald-600 border-emerald-200' },
    { label: 'Khata / Ledger', href: '/payments', icon: IndianRupee, color: 'bg-violet-50 text-violet-600 border-violet-200' },
    { label: 'Tasks', href: '/tasks', icon: ClipboardList, color: 'bg-teal-50 text-teal-600 border-teal-200' },
    { label: 'Broadcast', href: '/broadcast', icon: Megaphone, color: 'bg-rose-50 text-rose-600 border-rose-200' },
    { label: 'Workers', href: '/workers', icon: Users, color: 'bg-sky-50 text-sky-600 border-sky-200' },
    { label: 'Sites', href: '/sites', icon: Building2, color: 'bg-amber-50 text-amber-600 border-amber-200' },
    { label: 'Supervisors', href: '/supervisors', icon: UserCheck, color: 'bg-purple-50 text-purple-600 border-purple-200' },
    { label: 'AI Diagnostics', href: '/test-whatsapp', icon: Activity, color: 'bg-indigo-50 text-indigo-600 border-indigo-200' },
  ];

  return (
          <div className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-8 space-y-8">
            {/* 1. Page Header & Primary Snapshot */}
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-4 border-b border-[#e3e8ee] pb-4">
                <h1 className="text-2xl font-semibold tracking-tight text-[#1a1f36]">
                  Today
                </h1>
                <div className="flex items-center gap-2">
                  <span className="text-[12.5px] font-medium text-[#697386] tabular-nums">{today}</span>
                  <button
                    onClick={loadDashboardData}
                    disabled={loading}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white border border-[#d8dee4] text-[12.5px] font-medium text-[#3c4257] hover:bg-[#f7f9fc] shadow-[0_1px_1px_rgba(0,0,0,0.03)] transition-colors"
                    title="Refresh Data"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 text-[#697386] ${loading ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                </div>
              </div>

                    {/* Primary Metrics Strip (Stripe Divided Grid) */}
                    <div className="border border-[#e3e8ee] rounded-lg bg-white grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#e3e8ee]">
                      {/* Panel 1: Workers Present */}
                      <div className="p-5 space-y-1.5">
                        <div className="flex items-center justify-between text-[13px] font-medium text-[#4f566b]">
                          <span>Workers present</span>
                          <span className="text-[12px] text-[#697386] tabular-nums">{summary?.percentage ?? 0}% turnout</span>
                        </div>
                          <div className="text-2xl font-semibold text-[#1a1f36] tabular-nums">
                            {summary?.presentCount ?? 0}{' '}
                            <span className="text-[14px] font-normal text-[#697386]">/ {summary?.expectedCount ?? 0}</span>
                          </div>
                          <p className="text-[12px] text-[#697386]">Active across assigned sites</p>
                        </div>

                            {/* Panel 2: Active Hajri Balance */}
                            <div className="p-5 space-y-1.5">
                              <div className="flex items-center justify-between text-[13px] font-medium text-[#4f566b]">
                                <span>Active Hajri balance</span>
                                <Link href="/attendance" className="text-[12px] font-medium text-[#635bff] hover:text-[#5469d4]">
                                  View
                                </Link>
                              </div>
                                <div className="text-2xl font-semibold text-[#1a1f36] tabular-nums">
                                  {summary?.totalHajriToday ? `${summary.totalHajriToday} Hajri` : '0.0 Hajri'}
                                </div>
                                  <p className="text-[12px] text-[#697386]">
                                    {summary?.totalHajriToday ? "Calculated from today's checkouts" : 'Shift inactive (Asia/Kolkata IST)'}
                                  </p>
                              </div>

                                  {/* Panel 3: WhatsApp Reports */}
                                  <div className="p-5 space-y-1.5">
                                    <div className="flex items-center justify-between text-[13px] font-medium text-[#4f566b]">
                                      <span>WhatsApp reports</span>
                                      <Link href="/test-whatsapp" className="text-[12px] font-medium text-[#635bff] hover:text-[#5469d4]">
                                        View
                                      </Link>
                                    </div>
                                      <div className="text-2xl font-semibold text-[#1a1f36] tabular-nums">
                                        {recentSessions.length} <span className="text-[14px] font-normal text-[#697386]">dispatched</span>
                                      </div>
                                      <p className="text-[12px] text-[#697386]">YuNet + SFace AI verification</p>
                                    </div>
                                  </div>
                                </div>

                                {/* 2. Workforce Insights Overview */}
                                <div className="space-y-3">
                                    <div className="flex items-center justify-between border-b border-[#e3e8ee] pb-3">
                                      <h2 className="text-lg font-semibold text-[#1a1f36]">Workforce overview</h2>
                                      <Link href="/payments" className="text-[13px] font-medium text-[#635bff] hover:text-[#5469d4]">
                                        Open Khata Ledger
                                      </Link>
                                    </div>

                                      <div className="border border-[#e3e8ee] rounded-lg bg-white grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#e3e8ee]">
                                        {/* Metric 1 */}
                                              <div className="p-5 space-y-2">
                                                <div className="flex items-center gap-2">
                                                  <span className="text-[13px] font-medium text-[#4f566b]">Workers present today</span>
                                                  <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[11px] font-medium tabular-nums">
                                                    {summary?.percentage ?? 0}%
                                                  </span>
                                                </div>
                                                  <div className="text-2xl font-semibold text-[#1a1f36] tracking-tight tabular-nums">
                                                    {summary?.presentCount ?? 0}
                                                  </div>
                                                  <div className="text-[12px] text-[#697386]">Verified by YuNet &amp; SFace AI</div>
                                                </div>

                                                {/* Metric 2 */}
                                                      <div className="p-5 space-y-2">
                                                        <div className="flex items-center gap-2">
                                                          <span className="text-[13px] font-medium text-[#4f566b]">AI recognition accuracy</span>
                                                          <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[11px] font-medium tabular-nums">
                                                            {summary?.aiRecognitionAccuracy ?? 100}% verified
                                                          </span>
                                                        </div>
                                                          <div className="text-2xl font-semibold text-[#1a1f36] tracking-tight tabular-nums">
                                                            {summary?.aiRecognitionAccuracy ?? 100}%
                                                          </div>
                                                          <div className="text-[12px] text-[#697386]">128-d Cosine Vector matching</div>
                                                        </div>

                                                        {/* Metric 3 */}
                                                              <div className="p-5 space-y-2">
                                                                <div className="flex items-center gap-2">
                                                                  <span className="text-[13px] font-medium text-[#4f566b]">Active sites &amp; projects</span>
                                                                  <span className="px-1.5 py-0.5 rounded bg-[#f7f9fc] text-[#4f566b] border border-[#e3e8ee] text-[11px] font-medium tabular-nums">
                                                                    Multi-tenant
                                                                  </span>
                                                                </div>
                                                                  <div className="text-2xl font-semibold text-[#1a1f36] tracking-tight tabular-nums">
                                                                    {summary?.siteSummaries.length ?? 0}
                                                                  </div>
                                                                  <div className="text-[12px] text-[#697386]">Synced with Firestore</div>
                                                                </div>
                                                              </div>
                                                          </div>

                                                            {/* 3. Quick Modules & Active Sites */}
                                                            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 pt-1">
                                                              {/* Left 2-Cols: Quick Modules */}
                                                              <div className="lg:col-span-2 space-y-3">
                                                                <div className="flex items-center justify-between">
                                                                  <h2 className="text-[15px] font-semibold text-[#1a1f36]">Workforce modules</h2>
                                                                </div>

                                                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                                                                  {recommendedPills.map((pill) => {
                                                                    const Icon = pill.icon;
                                                                    return (
                                                                      <Link
                                                                        key={pill.label}
                                                                        href={pill.href}
                                                                        className="p-3.5 rounded-lg border border-[#e3e8ee] bg-white hover:bg-[#fafbfc] hover:border-[#cbd5e1] flex items-center gap-3 transition-colors group"
                                                                      >
                                                                        <Icon className="w-4 h-4 text-[#697386] group-hover:text-[#635bff] shrink-0 transition-colors" />
                                                                        <span className="text-[13px] font-medium text-[#3c4257] group-hover:text-[#1a1f36] truncate">
                                                                          {pill.label}
                                                                        </span>
                                                                      </Link>
                                                                    );
                                                                  })}
                                                                </div>
                                                              </div>

                                                              {/* Right 1-Col: Active Sites Breakdown */}
                                                              <div className="space-y-3">
                                                                <div className="flex items-center justify-between">
                                                                    <h2 className="text-[15px] font-semibold text-[#1a1f36]">
                                                                      Active sites ({summary?.siteSummaries.length ?? 0})
                                                                    </h2>
                                                                      <Link href="/sites" className="text-[13px] font-medium text-[#635bff] hover:text-[#5469d4]">
                                                                        Manage
                                                                      </Link>
                                                                    </div>

                                                                    {loading ? (
            <div className="py-8 text-center text-[13px] text-[#697386]">Loading sites...</div>
                                                                    ) : summary?.siteSummaries.length === 0 ? (
                                                                        <div className="border border-[#e3e8ee] rounded-lg p-6 text-center text-[13px] text-[#697386]">
                                                                          No active sites found. Click &quot;Seed Test Data&quot; to initialize.
                                                                        </div>
                                                                        ) : (
                                                                          <div className="border border-[#e3e8ee] rounded-lg divide-y divide-[#e3e8ee] bg-white">
                                                                            {summary?.siteSummaries.map((site) => (
                                                                              <Link
                                                                                key={site.siteId}
                                                                                href={`/sites/${site.siteId}/attendance`}
                                                                                className="p-3.5 flex items-center justify-between gap-3 hover:bg-[#fafbfc] transition-colors"
                                                                              >
                                                                                    <div className="min-w-0">
                                                                                      <h3 className="text-[13px] font-medium text-[#1a1f36] truncate">{site.siteName}</h3>
                                                                                      <p className="text-[12px] text-[#697386] mt-0.5 tabular-nums">
                                                                                        {site.presentCount} / {site.expectedCount} present · {site.totalHajri} Hajri
                                                                                      </p>
                                                                                    </div>
                                                                                      <span className="px-2 py-0.5 rounded bg-[#f7f9fc] border border-[#e3e8ee] text-[12px] font-medium text-[#3c4257] tabular-nums shrink-0">
                                                                                        {site.expectedCount > 0
                                                                                          ? `${Math.round((site.presentCount / site.expectedCount) * 100)}%`
                                                                                          : '0%'}
                                                                                  </span>
                                                                              </Link>
                                                                            ))}
                                                                          </div>
          )}
                                                                        </div>
                                                                      </div>
    </div>
                                                                );
}
