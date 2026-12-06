'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Send,
  Users,
  Building2,
  X,
  Search,
  UserCheck,
  Radio,
  FileText,
} from 'lucide-react';
import { BroadcastService } from '@/services/broadcast.service';
import { SitesService } from '@/services/sites.service';
import { WorkersService } from '@/services/workers.service';
import { SupervisorsService } from '@/services/supervisors.service';
import { getTodayDateString } from '@/lib/formatters';
import type { BroadcastLog, BroadcastTargetGroup, BroadcastPresetTemplate } from '@/types/broadcast';
import type { Site } from '@/types/site';

export default function BroadcastPage() {
  const [logs, setLogs] = useState<BroadcastLog[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [workerCount, setWorkerCount] = useState<number>(0);
  const [supervisorCount, setSupervisorCount] = useState<number>(0);

  const [loading, setLoading] = useState<boolean>(true);
  const [dispatching, setDispatching] = useState<boolean>(false);
  const [notificationStatus, setNotificationStatus] = useState<{
    msg: string;
    type: 'success' | 'error';
  } | null>(null);

  // Form State
  const [formTitle, setFormTitle] = useState<string>('');
  const [formMessage, setFormMessage] = useState<string>('');
  const [formCategory, setFormCategory] = useState<'holiday' | 'safety' | 'event' | 'payment' | 'general'>('general');
  const [formTargetGroup, setFormTargetGroup] = useState<BroadcastTargetGroup>('all');
  const [formSiteId, setFormSiteId] = useState<string>('');

  const [searchTerm, setSearchTerm] = useState<string>('');

  const todayStr = getTodayDateString();

  // Preset Announcement Templates
  const presets: BroadcastPresetTemplate[] = [
    {
      id: 'preset_holiday',
      title: '🚨 Holiday Announcement',
      category: 'holiday',
      icon: 'Umbrella',
      defaultTitle: 'Urgent Holiday Notice - Site Closed Tomorrow',
      defaultMessage:
        'Dear Workforce Team,\n\nPlease note that tomorrow will be a full holiday for all workers and supervisors. Work on site will remain closed due to heavy rain / festival. Regular work shift will resume as normal day after tomorrow at 8:00 AM.',
    },
    {
      id: 'preset_safety',
      title: '⚠️ Safety Warning',
      category: 'safety',
      icon: 'AlertTriangle',
      defaultTitle: 'Mandatory Site Safety & Helmet Warning',
      defaultMessage:
        'Safety First Alert ⚠️:\n\nAll labours and supervisors entering the construction site tomorrow must wear mandatory safety helmets, reflective jackets, and safety boots. Entry without complete safety gear will strictly NOT be permitted.',
    },
    {
      id: 'preset_shift',
      title: '🏗️ Shift Change Notice',
      category: 'event',
      icon: 'Clock',
      defaultTitle: 'Revised Work Shift Timings Notice',
      defaultMessage:
        'Attention All Teams:\n\nPlease note revised site shift timing starting tomorrow. Morning shift check-in starts strictly at 8:00 AM. Late check-ins after 9:30 AM will be recorded as late shifts.',
    },
    {
      id: 'preset_payment',
      title: '💵 Wage & Ledger Credit',
      category: 'payment',
      icon: 'IndianRupee',
      defaultTitle: 'Weekly Worker Wages & Ledger Release',
      defaultMessage:
        'Payment Update 💵:\n\nWeekly worker wages and advance payouts for the current cycle have been processed & updated in your Khata ledger. Please check with your site supervisor for cash payout receipts.',
    },
    {
      id: 'preset_general',
      title: '📢 General Meeting Notice',
      category: 'general',
      icon: 'Megaphone',
      defaultTitle: 'Important Site Briefing Meeting',
      defaultMessage:
        'Attention All Workers & Supervisors:\n\nPlease report to the site main office tomorrow morning at 8:30 AM for a brief site safety and work allocation meeting before starting your shift.',
    },
  ];

  // Load Initial Data
  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [logsData, sitesData, workersData, supsData] = await Promise.all([
        BroadcastService.getBroadcastLogs(),
        SitesService.getSites(),
        WorkersService.getWorkers(),
        SupervisorsService.getSupervisors(),
      ]);
      setLogs(logsData);
      setSites(sitesData);
      setWorkerCount(workersData.length);
      setSupervisorCount(supsData.length);
    } catch (err) {
      console.error('Failed to load broadcast page data:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Apply Preset Template
  const handleApplyPreset = (preset: BroadcastPresetTemplate) => {
    setFormTitle(preset.defaultTitle);
    setFormMessage(preset.defaultMessage);
    setFormCategory(preset.category);
  };

  // Estimate Audience Recipient Count
  const estimatedRecipientCount = useMemo(() => {
    if (formTargetGroup === 'workers') return workerCount;
    if (formTargetGroup === 'supervisors') return supervisorCount;
    if (formTargetGroup === 'all') return workerCount + supervisorCount;
    return Math.max(1, Math.round((workerCount + supervisorCount) / Math.max(1, sites.length)));
  }, [formTargetGroup, workerCount, supervisorCount, sites.length]);

  // Submit Broadcast Dispatch
  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formTitle.trim()) {
      alert('Please enter an announcement title');
      return;
    }
    if (!formMessage.trim()) {
      alert('Please enter the announcement message content');
      return;
    }

    if (!confirm(`Are you sure you want to dispatch this WhatsApp broadcast to approximately ${estimatedRecipientCount} recipient(s)?`)) {
      return;
    }

    setDispatching(true);
    setNotificationStatus(null);
    try {
      const res = await BroadcastService.sendBroadcast({
        title: formTitle,
        message: formMessage,
        category: formCategory,
        targetGroup: formTargetGroup,
        siteId: formTargetGroup === 'site' ? formSiteId : undefined,
      });

      if (res.success) {
        setNotificationStatus({
          msg: `✅ WhatsApp Broadcast dispatched successfully! (${res.successCount} delivered, ${res.failureCount} failed out of ${res.recipientCount})`,
          type: 'success',
        });
        setFormTitle('');
        setFormMessage('');
        await loadData();
      } else {
        setNotificationStatus({
          msg: `⚠️ Broadcast alert: ${res.error || (res.errors && res.errors.join(', ')) || 'Dispatch incomplete'}`,
          type: 'error',
        });
      }
    } catch (err: any) {
      console.error('Broadcast dispatch error:', err);
      setNotificationStatus({
        msg: `❌ Failed to dispatch broadcast: ${err?.message || 'Network error'}`,
        type: 'error',
      });
    } finally {
      setDispatching(false);
    }
  };

  // Filtered Past Logs
  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      const query = searchTerm.toLowerCase();
      return (
        log.title.toLowerCase().includes(query) ||
        log.message.toLowerCase().includes(query) ||
        (log.siteName && log.siteName.toLowerCase().includes(query))
      );
    });
  }, [logs, searchTerm]);

  return (
      <div className="max-w-6xl w-full mx-auto px-4 sm:px-8 py-8 space-y-6 min-w-0 overflow-x-hidden">
        {/* Top Banner Header */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-[#e3e8ee] pb-4 min-w-0 w-full">
            <div className="min-w-0 flex-1">
                <h1 className="text-2xl font-semibold text-[#1a1f36] tracking-tight">
                  Workforce Broadcast &amp; Notice Board
                </h1>
                  <p className="text-[13px] text-[#4f566b] mt-0.5">
                    Dispatch 1-click WhatsApp notices, holiday updates, safety warnings, and instructions to workers &amp; supervisors.
                  </p>
                </div>

                    <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
                      <div className="px-3 py-1.5 rounded-md bg-[#f7f9fc] border border-[#e3e8ee] text-[#3c4257] text-[12.5px] font-medium flex items-center gap-2 tabular-nums">
                        <Users className="w-3.5 h-3.5 text-[#697386] shrink-0" />
                        <span>Total reach: {workerCount + supervisorCount} contacts</span>
                      </div>
                    </div>
                  </div>

                  {/* Notification Toast */}
                  {notificationStatus && (
                    <div
                      className={`p-3.5 rounded-md border flex items-center justify-between text-[13px] font-medium min-w-0 ${notificationStatus.type === 'success'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                    >
          <span className="break-words min-w-0 flex-1">{notificationStatus.msg}</span>
          <button onClick={() => setNotificationStatus(null)} className="p-1 hover:bg-black/5 rounded shrink-0 ml-2">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 1-Touch Speed Presets Bar */}
      <div className="space-y-2.5">
        <label className="text-[12.5px] font-medium text-[#4f566b] block">
          Announcement Templates (Click to Auto-Fill)
        </label>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
          {presets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => handleApplyPreset(preset)}
              className="p-3 rounded-md border border-[#e3e8ee] bg-white hover:bg-[#f7f9fc] hover:border-[#cbd5e1] text-left transition-colors space-y-0.5"
            >
              <div className="text-[12.5px] font-medium text-[#1a1f36] truncate">{preset.title}</div>
              <div className="text-[11px] text-[#697386] line-clamp-1">{preset.defaultTitle}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Main Broadcast Composer & Preview Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Broadcast Composer Form */}
        <div className="lg:col-span-2 border border-[#e3e8ee] rounded-lg bg-white p-6 space-y-5">
          <div className="border-b border-[#e3e8ee] pb-3 flex items-center justify-between">
            <h2 className="text-[15px] font-semibold text-[#1a1f36] flex items-center gap-2">
              <Radio className="w-4 h-4 text-[#635bff]" />
              <span>Compose WhatsApp Announcement</span>
            </h2>
            <span className="text-[12px] text-[#697386]">Asia/Kolkata IST</span>
          </div>

          <form onSubmit={handleSendBroadcast} className="space-y-4 text-[13px]">
            {/* Target Audience Selector */}
            <div className="space-y-1.5">
              <label className="font-medium text-[12.5px] text-[#3c4257] block">Select Target Audience *</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { key: 'all', label: 'Entire Workforce', desc: 'Workers + Supervisors', icon: Users },
                  { key: 'workers', label: 'Workers Only', desc: `${workerCount} Labours`, icon: Users },
                  { key: 'supervisors', label: 'Supervisors Only', desc: `${supervisorCount} Supervisors`, icon: UserCheck },
                  {key: 'site', label: 'Specific Site', desc: 'Select Site Team', icon: Building2 },
                ].map((item) => {
                  const Icon = item.icon;
                  const isSelected = formTargetGroup === item.key;
                  return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setFormTargetGroup(item.key as BroadcastTargetGroup)}
                    className={`p-3 rounded-md border text-left transition-colors ${isSelected
                      ? 'bg-[#f7f9fc] border-[#635bff] text-[#1a1f36]'
                      : 'bg-white border-[#e3e8ee] text-[#4f566b] hover:bg-[#fafbfc]'
                      }`}
                  >
                      <div className="flex items-center gap-1.5 font-medium text-[12.5px]">
                        <Icon className={`w-3.5 h-3.5 ${isSelected ? 'text-[#635bff]' : 'text-[#697386]'}`} />
                  <span>{item.label}</span>
                </div>
                <div className="text-[11px] text-[#697386] mt-0.5">{item.desc}</div>
              </button>
              );
                })}
            </div>
          </div>

          {/* Site Dropdown (if Target is Specific Site) */}
          {formTargetGroup === 'site' && (
              <div className="p-3 rounded-md bg-[#f7f9fc] border border-[#e3e8ee] space-y-1">
                <label className="font-medium text-[12.5px] text-[#3c4257] block">Select Target Site *</label>
                <select
                  value={formSiteId}
                  onChange={(e) => setFormSiteId(e.target.value)}
                  className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                >
                  <option value="">-- Choose Construction Site --</option>
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.address || 'Site Gate'})
                    </option>
                  ))}
                </select>
              </div>
            )}

              {/* Notice Title */}
              <div>
                <label className="font-medium text-[12.5px] text-[#3c4257] block mb-1">Announcement Subject / Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Urgent Holiday Notice - Site Closed Tomorrow"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] focus:outline-none focus:border-[#635bff] text-[13px]"
                />
              </div>

              {/* Notice Message Content */}
              <div>
                <label className="font-medium text-[12.5px] text-[#3c4257] block mb-1">Notice Message Content (WhatsApp Body) *</label>
                <textarea
                  rows={5}
                  required
                  placeholder="Type your announcement details in clear bullet points..."
                  value={formMessage}
                  onChange={(e) => setFormMessage(e.target.value)}
                  className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] focus:outline-none focus:border-[#635bff] text-[13px] leading-relaxed"
                />
              </div>

              {/* Submit Button */}
                  <div className="pt-3 border-t border-[#e3e8ee] flex items-center justify-between gap-4">
                    <span className="text-[12.5px] text-[#4f566b]">
                      Will be delivered to approx. <strong className="text-[#1a1f36] font-semibold">{estimatedRecipientCount}</strong> contacts.
                    </span>
                    <button
                      type="submit"
                      disabled={dispatching}
                      className="px-4 py-2 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white font-medium text-[13px] transition-colors flex items-center gap-2"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{dispatching ? 'Dispatching...' : 'Send Broadcast'}</span>
                    </button>
                  </div>
                </form>
              </div>

              {/* Right 1 Col: Live WhatsApp Preview */}
              <div className="space-y-4">
                    <div className="border border-[#e3e8ee] rounded-lg bg-white p-5 space-y-3">
                      <h3 className="text-[13.5px] font-semibold text-[#1a1f36] flex items-center gap-1.5">
                        <FileText className="w-4 h-4 text-[#697386]" />
                        <span>WhatsApp Message Preview</span>
                      </h3>

                      {/* WhatsApp Chat Bubble Mockup */}
                            <div className="rounded-md p-3.5 bg-[#efeae2] border border-[#e3e8ee] text-[#1a1f36] space-y-2 text-[12.5px] leading-relaxed">
                              <div className="bg-white p-3.5 rounded-md border border-[#e3e8ee] space-y-2">
                                <div className="font-semibold text-emerald-800 text-[11px] uppercase tracking-wide border-b border-[#e3e8ee] pb-1">
                                  OFFICIAL NOTICE / ANNOUNCEMENT
                                </div>

                                  <div className="font-semibold text-[#1a1f36] text-[13px]">
                                    {formTitle || 'Sample Announcement Subject'}
                                  </div>

                                    <div className="text-[12px] text-[#3c4257] whitespace-pre-line">
                                      {formMessage || 'Your announcement message content will appear here cleanly formatted for workers and supervisors.'}
                                    </div>

                                      <div className="pt-2 border-t border-[#e3e8ee] text-[11px] text-[#697386] flex items-center justify-between">
                                        <span>Date: {todayStr}</span>
                                        <span className="text-emerald-700 font-medium">Sent via Averox AI</span>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </div>

                                {/* Broadcast History */}
                                <div className="border border-[#e3e8ee] rounded-lg bg-white p-6 space-y-4">
                                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#e3e8ee] pb-4">
                                    <div>
                                      <h2 className="text-[15px] font-semibold text-[#1a1f36]">Past Broadcast &amp; Notice Logs</h2>
                                      <p className="text-[12.5px] text-[#697386] mt-0.5">Historical record of all dispatched announcements.</p>
                                    </div>

                                    <div className="relative w-full sm:w-64">
                                      <Search className="w-3.5 h-3.5 text-[#8792a2] absolute left-3 top-2.5" />
                                      <input
                                        type="text"
                                        placeholder="Search announcements..."
                                        value={searchTerm}
                                        onChange={(e) => setSearchTerm(e.target.value)}
                                        className="w-full pl-9 pr-3 py-1.5 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                                      />
                                    </div>
                                  </div>

                                  {loading ? (
          <div className="py-8 text-center text-[13px] text-[#697386]">Loading broadcast logs...</div>
                                  ) : filteredLogs.length === 0 ? (
                                      <div className="py-8 text-center text-[13px] text-[#697386]">
                                        No past broadcast messages found. Send your first announcement above.
                                      </div>
                                      ) : (
                                        <div className="divide-y divide-[#e3e8ee]">
                                          {filteredLogs.map((log) => (
                                              <div key={log.id} className="py-4 space-y-2 first:pt-0 last:pb-0">
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                  <span className="font-semibold text-[14px] text-[#1a1f36]">{log.title}</span>
                                                  <div className="flex items-center gap-2">
                                                      <span className="px-2 py-0.5 rounded text-[11px] font-medium capitalize bg-[#f7f9fc] text-[#4f566b] border border-[#e3e8ee]">
                                                        Group: {log.targetGroup}
                                                      </span>
                                                        <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-50 text-emerald-700 tabular-nums">
                                                          {log.successCount} / {log.recipientCount} Delivered
                                                        </span>
                                                      </div>
                                                  </div>

                                                    <p className="text-[13px] text-[#3c4257] whitespace-pre-line bg-[#f7f9fc] p-3 rounded-md border border-[#e3e8ee]">
                                                      {log.message}
                                                    </p>

                                                      <div className="flex items-center justify-between text-[11.5px] text-[#697386]">
                                                        <span>Category: {log.category.toUpperCase()} {log.siteName ? `· Site: ${log.siteName}` : ''}</span>
                                                        <span>Dispatched: {log.sentAt?.toDate ? log.sentAt.toDate().toLocaleString() : todayStr}</span>
                                                      </div>
                                                    </div>
            ))}
                                                </div>
        )}
                                              </div>
                                            </div>
                                          );
}
