'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  History,
  RefreshCw,
  Receipt,
  Download,
  Printer,
} from 'lucide-react';
import { SitesService } from '@/services/sites.service';
import { AttendanceService } from '@/services/attendance.service';
import { SiteAssignmentsService } from '@/services/siteAssignments.service';
import { WorkersService } from '@/services/workers.service';
import { PaymentLedgerService } from '@/services/payment-ledger.service';
import { SiteMaterialsService } from '@/services/site-materials.service';
import { buildSiteTransactionRows, generateSiteTransactionsPdf } from '@/lib/site-transactions-pdf';
import { getWorkerDisplayName, getTodayDateString, formatTime, compareWorkerCodes } from '@/lib/formatters';
import type { Site } from '@/types/site';
import type { AttendanceRecord } from '@/types/attendance';
import type { Worker } from '@/types/worker';
import type { PaymentLedgerEntry } from '@/types/payment';
import type { SiteMaterialInward } from '@/types/material';

export default function SiteAttendancePage() {
  const params = useParams();
  const siteId = params?.siteId as string;

  const todayStr = getTodayDateString();
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [viewMode, setViewMode] = useState<'selected_date' | 'all_history' | 'transactions'>('selected_date');

  const [site, setSite] = useState<Site | null>(null);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [allSiteAttendance, setAllSiteAttendance] = useState<AttendanceRecord[]>([]);
  const [payments, setPayments] = useState<PaymentLedgerEntry[]>([]);
  const [materialInwards, setMaterialInwards] = useState<SiteMaterialInward[]>([]);
  const [assignedWorkers, setAssignedWorkers] = useState<Worker[]>([]);
  const [allWorkers, setAllWorkers] = useState<Worker[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [exportingPdf, setExportingPdf] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const tab = new URLSearchParams(window.location.search).get('tab');
      if (tab === 'transactions') {
        setViewMode('transactions');
      } else if (tab === 'all_history') {
        setViewMode('all_history');
      }
    }
  }, []);

  const loadSiteData = useCallback(async () => {
    if (!siteId) return;
    setLoading(true);
    try {
      const isAllHistory = viewMode === 'all_history' || viewMode === 'transactions';
      const dateParam = isAllHistory ? undefined : selectedDate;

      const [siteData, records, fullSiteAttendance, siteAssignments, workersList, allPayments, allInwards] = await Promise.all([
        SitesService.getSiteById(siteId),
        AttendanceService.getAttendanceRecords({ siteId, date: dateParam }),
        isAllHistory ? Promise.resolve<AttendanceRecord[] | null>(null) : AttendanceService.getAttendanceRecords({ siteId }),
        SiteAssignmentsService.getAssignmentsBySite(siteId, selectedDate || todayStr),
        WorkersService.getWorkers(),
        PaymentLedgerService.getPayments(),
        SiteMaterialsService.getMaterialInwards(),
      ]);

      const sortedRecords = records.slice().sort((a, b) => {
        const workerA = workersList.find((w) => w.id === a.workerId || w.workerCode === a.workerId);
        const workerB = workersList.find((w) => w.id === b.workerId || w.workerCode === b.workerId);
        return compareWorkerCodes(workerA || { name: a.workerId }, workerB || { name: b.workerId });
      });

      setSite(siteData);
      setAttendanceRecords(sortedRecords);
      setAllSiteAttendance(fullSiteAttendance ?? sortedRecords);
      setAllWorkers(workersList);
      setPayments(allPayments);
      setMaterialInwards(allInwards);

      const assignedWorkerList = workersList
        .filter((w) => siteAssignments.some((a) => a.workerId === w.id))
        .sort(compareWorkerCodes);
      setAssignedWorkers(assignedWorkerList);
    } catch (err) {
      console.error('Failed to load site attendance data:', err);
    } finally {
      setLoading(false);
    }
  }, [siteId, selectedDate, viewMode, todayStr]);

  useEffect(() => {
    loadSiteData();
  }, [loadSiteData]);

  // Date Navigation Helpers
  const handleShiftDate = (days: number) => {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() + days);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    setSelectedDate(`${yyyy}-${mm}-${dd}`);
    setViewMode('selected_date');
  };

  const getHajriBadgeStyle = (hajri: number | null | undefined) => {
    if (hajri === 1.0) return 'bg-blue-50 text-blue-700 border-blue-200';
    if (hajri === 1.5) return 'bg-amber-50 text-amber-700 border-amber-200';
    if (hajri === 2.0) return 'bg-purple-50 text-purple-700 border-purple-200';
    if (hajri === 2.5) return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    if (hajri === 3.0) return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    return 'bg-slate-50 text-slate-600 border-slate-200';
  };

  const totalHajriInView = attendanceRecords.reduce((sum, r) => {
    const h = typeof r.hajri === 'number' ? r.hajri : 0;
    return sum + h;
  }, 0);

  const totalWagesInView = attendanceRecords.reduce((sum, r) => {
    const workerObj = allWorkers.find(
      (w) => w.id === r.workerId || w.workerCode === r.workerId
    );
    const h = typeof r.hajri === 'number' ? r.hajri : 0;
    const rate = typeof workerObj?.dailyRate === 'number' && workerObj.dailyRate >= 0 ? workerObj.dailyRate : 0;
    return sum + Math.round(h * rate);
  }, 0);

  const uniquePresentCount = new Set(attendanceRecords.map((r) => r.workerId)).size;

  const transactionRows = site
    ? buildSiteTransactionRows(site, payments, materialInwards)
    : [];
  const totalTxCredit = transactionRows.reduce((sum, r) => sum + r.creditAmount, 0);
  const totalTxDebit = transactionRows.reduce((sum, r) => sum + r.debitAmount, 0);
  const clientReceivedTotal =
    site && typeof site.clientCashReceived === 'number' && site.clientCashReceived > 0
      ? site.clientCashReceived
      : totalTxCredit;

  const handleExportPdf = (mode: 'download' | 'print') => {
    if (!site) return;
    setExportingPdf(true);
    try {
      generateSiteTransactionsPdf({
        site,
        payments,
        materialInwards,
        attendanceRecords: allSiteAttendance,
        workers: allWorkers,
        includeAttendance: true,
        mode,
      });
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-8 space-y-6">
      {/* 1. Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-[#e3e8ee] pb-4">
        <div>
          <Link
            href="/sites"
            className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#635bff] hover:text-[#5469d4] transition-colors mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Sites</span>
          </Link>
          <h1 className="text-2xl font-semibold text-[#1a1f36] tracking-tight">
            {site ? site.name : 'Construction Site'} {viewMode === 'transactions' ? 'Transactions & Statement' : 'Logs'}
          </h1>
          {site?.address && <p className="text-[13px] text-[#697386] mt-0.5">{site.address}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => handleExportPdf('print')}
            disabled={loading || !site || exportingPdf}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white border border-[#d8dee4] text-[12.5px] font-medium text-[#3c4257] hover:bg-[#f7f9fc] transition-colors disabled:opacity-50"
            title="Open clean PDF statement for printing"
          >
            <Printer className="w-3.5 h-3.5 text-[#697386]" />
            <span>Print PDF</span>
          </button>
          <button
            onClick={() => handleExportPdf('download')}
            disabled={loading || !site || exportingPdf}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white text-[12.5px] font-medium transition-colors disabled:opacity-50"
            title="Download Excel-style PDF statement to send to client"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Statement PDF</span>
          </button>
          <button
            onClick={loadSiteData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white border border-[#d8dee4] text-[12.5px] font-medium text-[#3c4257] hover:bg-[#f7f9fc] transition-colors"
            title="Refresh"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#697386] ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* 2. Interactive Date Navigation Bar & History Toggle */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#e3e8ee] pb-4">
        {/* Left: View Mode Selector */}
        <div className="flex items-center gap-6 overflow-x-auto">
          <button
            onClick={() => setViewMode('selected_date')}
            className={`pb-1.5 text-[13px] font-medium border-b-2 transition-colors flex items-center gap-2 shrink-0 ${
              viewMode === 'selected_date'
                ? 'border-[#635bff] text-[#635bff]'
                : 'border-transparent text-[#4f566b] hover:text-[#1a1f36]'
            }`}
          >
            <Calendar className="w-4 h-4" />
            <span>Daily Site Log</span>
          </button>

          <button
            onClick={() => setViewMode('all_history')}
            className={`pb-1.5 text-[13px] font-medium border-b-2 transition-colors flex items-center gap-2 shrink-0 ${
              viewMode === 'all_history'
                ? 'border-[#635bff] text-[#635bff]'
                : 'border-transparent text-[#4f566b] hover:text-[#1a1f36]'
            }`}
          >
            <History className="w-4 h-4" />
            <span>All Site History</span>
          </button>

          <button
            onClick={() => setViewMode('transactions')}
            className={`pb-1.5 text-[13px] font-medium border-b-2 transition-colors flex items-center gap-2 shrink-0 ${
              viewMode === 'transactions'
                ? 'border-[#635bff] text-[#635bff]'
                : 'border-transparent text-[#4f566b] hover:text-[#1a1f36]'
            }`}
          >
            <Receipt className="w-4 h-4" />
            <span>Site Transactions ({transactionRows.length})</span>
          </button>
        </div>

        {/* Right: Date Navigation Controls */}
        {viewMode === 'selected_date' ? (
          <div className="flex items-center gap-2 w-full sm:w-auto justify-start sm:justify-end">
            <button
              onClick={() => handleShiftDate(-1)}
              className="p-1.5 rounded-md bg-white border border-[#d8dee4] text-[#4f566b] hover:bg-[#f7f9fc] hover:text-[#1a1f36] transition-colors"
              title="Previous Day"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-3 py-1.5 rounded-md bg-white border border-[#d8dee4] text-[13px] font-medium text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
            />

            <button
              onClick={() => handleShiftDate(1)}
              className="p-1.5 rounded-md bg-white border border-[#d8dee4] text-[#4f566b] hover:bg-[#f7f9fc] hover:text-[#1a1f36] transition-colors"
              title="Next Day"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            {selectedDate !== todayStr && (
              <button
                onClick={() => setSelectedDate(todayStr)}
                className="px-3 py-1.5 rounded-md bg-[#f7f9fc] hover:bg-[#edf1f7] text-[#635bff] font-medium text-[12.5px] border border-[#e3e8ee] transition-colors"
              >
                Today
              </button>
            )}
          </div>
        ) : viewMode === 'transactions' ? (
          <div className="flex items-center gap-2 text-[12.5px] font-medium text-[#4f566b]">
            <CheckCircle2 className="w-4 h-4 text-[#00875a]" />
            <span>Clean spreadsheet statement ready to download or print for client</span>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-[12.5px] font-medium text-[#4f566b]">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>Viewing all past &amp; present records for this site</span>
          </div>
        )}
      </div>

      {viewMode === 'transactions' ? (
        <>
          {/* Financial Transaction Summary Strip */}
          <div className="border border-[#e3e8ee] rounded-lg bg-white grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#e3e8ee]">
            <div className="p-5 space-y-1">
              <span className="text-[12.5px] font-medium text-[#4f566b]">Contract Base (Excl. GST)</span>
              <p className="text-2xl font-semibold text-[#1a1f36] tabular-nums">
                ₹{(site?.contractBookingAmount || 0).toLocaleString('en-IN')}
              </p>
            </div>
            <div className="p-5 space-y-1">
              <span className="text-[12.5px] font-medium text-[#4f566b]">Client Receipts Collected</span>
              <p className="text-2xl font-semibold text-[#00875a] tabular-nums">
                ₹{clientReceivedTotal.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="p-5 space-y-1">
              <span className="text-[12.5px] font-medium text-[#4f566b]">Total Site Outflows</span>
              <p className="text-2xl font-semibold text-[#c53030] tabular-nums">
                ₹{totalTxDebit.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="p-5 space-y-1">
              <span className="text-[12.5px] font-medium text-[#4f566b]">Net Cash Position</span>
              <p className={`text-2xl font-semibold tabular-nums ${clientReceivedTotal - totalTxDebit >= 0 ? 'text-[#635bff]' : 'text-[#b7791f]'}`}>
                {clientReceivedTotal - totalTxDebit < 0
                  ? `-₹${Math.abs(clientReceivedTotal - totalTxDebit).toLocaleString('en-IN')}`
                  : `₹${(clientReceivedTotal - totalTxDebit).toLocaleString('en-IN')}`}
              </p>
            </div>
          </div>

          {/* Site Financial Transactions Table */}
          <div className="bg-white border border-[#e3e8ee] rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#e3e8ee] flex items-center justify-between">
              <h2 className="text-[14px] font-semibold text-[#1a1f36]">
                Site Transaction Ledger ({transactionRows.length})
              </h2>
              <span className="text-[12px] text-[#697386]">
                All credits, expenses &amp; material challans for {site?.name || 'Site'}
              </span>
            </div>

            {loading ? (
              <div className="p-12 text-center text-[13px] text-[#697386]">Loading site transactions...</div>
            ) : transactionRows.length === 0 ? (
              <div className="p-12 text-center space-y-2">
                <Receipt className="w-8 h-8 text-[#8792a2] mx-auto" />
                <p className="text-[14px] font-semibold text-[#1a1f36]">No transactions logged yet</p>
                <p className="text-[13px] text-[#697386] max-w-sm mx-auto">
                  Record milestone receipts, material inwards, or site expenses in Khata / Site Budget to populate this statement.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead className="bg-[#f7f9fc] text-[#4f566b] font-medium text-[12px] border-b border-[#e3e8ee]">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">#</th>
                      <th className="py-2.5 px-4 font-medium">Date</th>
                      <th className="py-2.5 px-4 font-medium">Type</th>
                      <th className="py-2.5 px-4 font-medium">Category</th>
                      <th className="py-2.5 px-4 font-medium">Party / Particulars</th>
                      <th className="py-2.5 px-4 font-medium">Mode / Ref</th>
                      <th className="py-2.5 px-4 text-right font-medium">Credit (+ ₹)</th>
                      <th className="py-2.5 px-4 text-right font-medium">Debit (- ₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e3e8ee] text-[#3c4257]">
                    {transactionRows.map((row, idx) => (
                      <tr key={row.id} className="hover:bg-[#fafbfc] transition-colors">
                        <td className="py-3 px-4 text-[#8792a2] tabular-nums">{idx + 1}</td>
                        <td className="py-3 px-4 font-mono text-[12.5px] text-[#1a1f36] whitespace-nowrap tabular-nums">
                          {row.date || '-'}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-medium border ${
                              row.type === 'Receipt'
                                ? 'bg-[#eefcf6] text-[#00875a] border-[#bcead5]'
                                : row.type === 'Material'
                                  ? 'bg-[#fefaf0] text-[#9c6500] border-[#f5dfa6]'
                                  : 'bg-[#f7f9fc] text-[#3c4257] border-[#e3e8ee]'
                            }`}
                          >
                            {row.type}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-[12.5px] text-[#4f566b] whitespace-nowrap">
                          {row.categoryLabel}
                        </td>
                        <td className="py-3 px-4 font-medium text-[#1a1f36]">
                          {row.partyAndParticulars}
                        </td>
                        <td className="py-3 px-4 text-[12px] text-[#697386]">
                          {row.methodOrRef || '-'}
                        </td>
                        <td className="py-3 px-4 text-right font-semibold text-[#00875a] tabular-nums whitespace-nowrap">
                          {row.creditAmount > 0 ? `+₹${row.creditAmount.toLocaleString('en-IN')}` : '-'}
                        </td>
                        <td className="py-3 px-4 text-right font-semibold text-[#c53030] tabular-nums whitespace-nowrap">
                          {row.debitAmount > 0 ? `₹${row.debitAmount.toLocaleString('en-IN')}` : '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-[#f7f9fc] border-t border-[#e3e8ee] font-semibold text-[#1a1f36]">
                    <tr>
                      <td colSpan={6} className="py-3 px-4 text-right text-[12.5px] text-[#4f566b]">
                        TOTAL
                      </td>
                      <td className="py-3 px-4 text-right text-[#00875a] tabular-nums whitespace-nowrap">
                        +₹{totalTxCredit.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-4 text-right text-[#c53030] tabular-nums whitespace-nowrap">
                        ₹{totalTxDebit.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        </>
      ) : (
        <>
          {/* 3. Summary KPI Strip */}
      <div className="border border-[#e3e8ee] rounded-lg bg-white grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#e3e8ee]">
        <div className="p-5 space-y-1">
          <span className="text-[12.5px] font-medium text-[#4f566b]">
            {viewMode === 'all_history' ? 'Total sessions recorded' : 'Assigned workforce'}
          </span>
          <p className="text-2xl font-semibold text-[#1a1f36] tabular-nums">
            {viewMode === 'all_history' ? attendanceRecords.length : assignedWorkers.length}
          </p>
        </div>

        <div className="p-5 space-y-1">
          <span className="text-[12.5px] font-medium text-[#4f566b]">
            {viewMode === 'all_history' ? 'Total unique workers' : 'Present on date'}
          </span>
          <p className="text-2xl font-semibold text-[#1a1f36] tabular-nums">{uniquePresentCount}</p>
        </div>

        <div className="p-5 space-y-1">
          <span className="text-[12.5px] font-medium text-[#4f566b]">
            Total Hajri earned
          </span>
          <p className="text-2xl font-semibold text-[#1a1f36] tabular-nums">{totalHajriInView.toFixed(1)} Hajri</p>
        </div>

        <div className="p-5 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12.5px] font-medium text-[#4f566b]">
              Total labour wages
            </span>
            <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700">
              Worker specific
            </span>
          </div>
          <p className="text-2xl font-semibold text-[#1a1f36] tabular-nums">
            ₹{totalWagesInView.toLocaleString('en-IN')}
          </p>
          <p className="text-[12px] text-[#697386]">
            Calculated from worker-specific rates &amp; shifts
          </p>
        </div>
      </div>

      {/* 4. Attendance Records Table */}
      <div className="bg-white border border-[#e3e8ee] rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#e3e8ee] flex items-center justify-between">
          <h2 className="text-[14px] font-semibold text-[#1a1f36]">
            {viewMode === 'all_history'
              ? `All Historical Logs for ${site?.name || 'Site'} (${attendanceRecords.length})`
              : `Worker Attendance Logs on ${selectedDate} (${attendanceRecords.length})`}
          </h2>
        </div>

        {loading ? (
          <div className="p-12 text-center text-[13px] text-[#697386]">Loading site records...</div>
        ) : attendanceRecords.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Building2 className="w-8 h-8 text-[#8792a2] mx-auto" />
            <p className="text-[14px] font-semibold text-[#1a1f36]">
              No attendance recorded on {viewMode === 'all_history' ? 'this site' : selectedDate}
            </p>
            <p className="text-[13px] text-[#697386] max-w-sm mx-auto">
              Use the date picker at the top to check yesterday or previous dates, or click &quot;All Site History&quot;.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="bg-[#f7f9fc] text-[#4f566b] font-medium text-[12px] border-b border-[#e3e8ee]">
                <tr>
                  {viewMode === 'all_history' && <th className="py-2.5 px-5 font-medium">Date</th>}
                  <th className="py-2.5 px-5 font-medium">Worker</th>
                  <th className="py-2.5 px-4 font-medium">Check-In</th>
                  <th className="py-2.5 px-4 font-medium">Check-Out</th>
                  <th className="py-2.5 px-4 font-medium">Worked</th>
                  <th className="py-2.5 px-4 font-medium">Hajri</th>
                  <th className="py-2.5 px-4 font-medium">Daily Rate</th>
                  <th className="py-2.5 px-4 font-medium">Calculated Wage</th>
                  <th className="py-2.5 px-5 text-right font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e3e8ee] text-[#3c4257]">
                {attendanceRecords.map((r) => {
                  const workerObj = allWorkers.find(
                    (w) => w.id === r.workerId || w.workerCode === r.workerId
                  );
                  const hajriVal = typeof r.hajri === 'number' ? r.hajri : 0;
                  const dailyRate = typeof workerObj?.dailyRate === 'number' && workerObj.dailyRate >= 0 ? workerObj.dailyRate : 0;
                  const earnedWages = Math.round(hajriVal * dailyRate);

                  return (
                    <tr key={r.id} className="hover:bg-[#fafbfc] transition-colors">
                      {viewMode === 'all_history' && (
                        <td className="py-3 px-5 font-mono text-[12.5px] font-medium text-[#1a1f36]">
                          {r.date}
                        </td>
                      )}
                      <td className="py-3 px-5">
                        <div className="font-medium text-[#1a1f36]">
                          {workerObj ? getWorkerDisplayName(workerObj) : r.workerId}
                        </div>
                        {workerObj?.phone && (
                          <span className="text-[11.5px] text-[#697386] font-mono">{workerObj.phone}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-[#4f566b] tabular-nums">
                        {formatTime(r.checkInTime, '10:00 AM')}
                      </td>
                      <td className="py-3 px-4 text-[#4f566b] tabular-nums">
                        {formatTime(r.checkOutTime, '-')}
                      </td>
                      <td className="py-3 px-4 text-[#697386] tabular-nums">
                        {r.workedHours || 'In Progress'}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded text-[11.5px] font-medium border ${getHajriBadgeStyle(
                            r.hajri
                          )}`}
                        >
                          {r.hajri !== undefined && r.hajri !== null
                            ? `${r.hajri} (${r.hajriLabel || (r.hajri === 0 ? 'In Progress' : 'Normal')})`
                            : '0.0 (In Progress)'}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-[12.5px] text-[#4f566b] tabular-nums">
                        {dailyRate > 0 ? `₹${dailyRate.toLocaleString('en-IN')}/day` : <span className="text-[#8792a2]">Not set</span>}
                      </td>
                      <td className="py-3 px-4 font-mono font-medium text-[#1a1f36] tabular-nums">
                        ₹{earnedWages.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-5 text-right">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11.5px] font-medium capitalize bg-emerald-50 text-emerald-700">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>{r.status}</span>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
        </>
      )}
    </div>
  );
}
