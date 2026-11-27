'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import {
  Building2,
  Plus,
  ArrowUpRight,
  TrendingUp,
  Receipt,
  Store,
  Users,
  HardHat,
  CheckCircle2,
  AlertTriangle,
  Pencil,
  X,
  RefreshCw,
  Search,
  FileSpreadsheet,
} from 'lucide-react';
import { SitesService } from '@/services/sites.service';
import { PaymentLedgerService } from '@/services/payment-ledger.service';
import { AttendanceService } from '@/services/attendance.service';
import { WorkersService } from '@/services/workers.service';
import { getTodayDateString } from '@/lib/formatters';
import type { Site } from '@/types/site';
import type { PaymentLedgerEntry, PaymentCategory, PaymentMethod } from '@/types/payment';
import type { AttendanceRecord } from '@/types/attendance';
import type { Worker } from '@/types/worker';

interface SiteFinancialMetric {
  site: Site;
  code: string;
  clientName: string;
  projectSize: string;
  tradeCategory: string;
  contractBooking: number;
  targetBudget: number;
  clientCashReceived: number;
  percentCollected: number;
  // Cost breakdown
  materialSpent: number;
  labourSpent: number;
  thikedarSpent: number;
  pettySpent: number;
  totalSpent: number;
  percentBudgetUsed: number;
  netPosition: number; // clientCashReceived - totalSpent
  isPositive: boolean;
}

const formatLakhsCr = (amount: number): string => {
  if (isNaN(amount) || amount === 0) return '0.00 L';
  if (amount >= 10000000) {
    return `${(amount / 10000000).toFixed(2)} Cr`;
  }
  return `${(amount / 100000).toFixed(2)} L`;
};

// Default heuristics for sites that don't have budget details configured yet
const getDefaultSiteMetadata = (site: Site, index: number) => {
  const code = site.code || (site.name ? site.name.replace(/\s+/g, '-').slice(0, 8).toUpperCase() : `SITE-${index + 1}`);
  const clientName = site.clientName || 'Turnkey Corporate Client';
  const projectSize = site.projectSize || '6,500 sq ft turnkey';
  const tradeCategory = site.tradeCategory || (index % 3 === 0 ? 'Carpentry & Woodwork' : index % 3 === 1 ? 'Electrical & Plumbing' : 'Painting & Polishing');
  const contractBooking = site.contractBookingAmount && site.contractBookingAmount > 0 ? site.contractBookingAmount : (index === 0 ? 7200000 : index === 1 ? 4800000 : 3500000);
  const targetBudget = site.targetBudget && site.targetBudget > 0 ? site.targetBudget : Math.round(contractBooking * 0.75);
  const clientCashReceived = typeof site.clientCashReceived === 'number' && site.clientCashReceived >= 0 ? site.clientCashReceived : Math.round(contractBooking * 0.25);

  return {
    code,
    clientName,
    projectSize,
    tradeCategory,
    contractBooking,
    targetBudget,
    clientCashReceived,
  };
};

export default function SiteBudgetAnalysis() {
  const [loading, setLoading] = useState<boolean>(true);
  const [sites, setSites] = useState<Site[]>([]);
  const [payments, setPayments] = useState<PaymentLedgerEntry[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Modals state
  const [milestoneSite, setMilestoneSite] = useState<Site | null>(null);
  const [milestoneAmount, setMilestoneAmount] = useState<string>('');
  const [milestoneDate, setMilestoneDate] = useState<string>(getTodayDateString());
  const [milestoneMethod, setMilestoneMethod] = useState<string>('bank_transfer');
  const [milestoneNotes, setMilestoneNotes] = useState<string>('');
  const [submittingMilestone, setSubmittingMilestone] = useState<boolean>(false);

  const [expenseSite, setExpenseSite] = useState<Site | null>(null);
  const [expenseAmount, setExpenseAmount] = useState<string>('');
  const [expenseCategory, setExpenseCategory] = useState<'material' | 'wage' | 'contractor' | 'petty'>('material');
  const [expensePaidTo, setExpensePaidTo] = useState<string>('');
  const [expenseMethod, setExpenseMethod] = useState<PaymentMethod>('gpay');
  const [expenseDate, setExpenseDate] = useState<string>(getTodayDateString());
  const [expenseNotes, setExpenseNotes] = useState<string>('');
  const [submittingExpense, setSubmittingExpense] = useState<boolean>(false);

  const [editBudgetSite, setEditBudgetSite] = useState<Site | null>(null);
  const [editCode, setEditCode] = useState<string>('');
  const [editClientName, setEditClientName] = useState<string>('');
  const [editProjectSize, setEditProjectSize] = useState<string>('');
  const [editTradeCategory, setEditTradeCategory] = useState<string>('');
  const [editBookingAmount, setEditBookingAmount] = useState<string>('');
  const [editTargetBudget, setEditTargetBudget] = useState<string>('');
  const [editCashReceived, setEditCashReceived] = useState<string>('');
  const [submittingEditBudget, setSubmittingEditBudget] = useState<boolean>(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [sitesData, paymentsData, attendanceData, workersData] = await Promise.all([
        SitesService.getSites(),
        PaymentLedgerService.getPayments(),
        AttendanceService.getAttendanceRecords(),
        WorkersService.getWorkers(),
      ]);
      setSites(sitesData);
      setPayments(paymentsData);
      setAttendanceRecords(attendanceData);
      setWorkers(workersData);
    } catch (err) {
      console.error('Failed to load Site Budget & P&L data:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Worker daily rate lookup map for worker-specific attendance wage calculations
  const workerRateMap = useMemo(() => {
    const map = new Map<string, number>();
    workers.forEach((w) => {
      map.set(w.id, typeof w.dailyRate === 'number' ? w.dailyRate : 0);
    });
    return map;
  }, [workers]);

  // Compute metrics per site
  const siteMetrics: SiteFinancialMetric[] = useMemo(() => {
    return sites.map((site, index) => {
      const defaults = getDefaultSiteMetadata(site, index);

      const code = site.code || defaults.code;
      const clientName = site.clientName || defaults.clientName;
      const projectSize = site.projectSize || defaults.projectSize;
      const tradeCategory = site.tradeCategory || defaults.tradeCategory;
      const contractBooking = typeof site.contractBookingAmount === 'number' ? site.contractBookingAmount : defaults.contractBooking;
      const targetBudget = typeof site.targetBudget === 'number' ? site.targetBudget : defaults.targetBudget;
      const clientCashReceived = typeof site.clientCashReceived === 'number' ? site.clientCashReceived : defaults.clientCashReceived;

      // Filter payments recorded directly for this site
      const sitePayments = payments.filter((p) => p.siteId === site.id);

      // 1. Material Purchases: category === 'material' | 'vendor'
      const materialSpent = sitePayments
        .filter((p) => p.category === 'material' || p.category === 'vendor')
        .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

      // 2. Labour & Mistry Wages:
      // Worker-specific wages from attendance on this site: sum(hajri * worker.dailyRate)
      const siteAttendance = attendanceRecords.filter((a) => a.siteId === site.id);
      const attendanceLabourWages = siteAttendance.reduce((sum, a) => {
        const rate = workerRateMap.get(a.workerId) || 0;
        const hajri = typeof a.hajri === 'number' ? a.hajri : 0;
        return sum + Math.round(hajri * rate);
      }, 0);

      const paymentLabourWages = sitePayments
        .filter((p) => p.category === 'wage' || p.category === 'advance')
        .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

      // Labour cost reflects worker-specific earned attendance wages plus recorded wage payments
      const labourSpent = Math.max(attendanceLabourWages, paymentLabourWages);

      // 3. Thikedars (Ceiling/Polish / Subcontractor)
      const thikedarSpent = sitePayments
        .filter((p) => p.category === 'equipment' || p.category === 'other')
        .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

      // 4. Site Petty & Debris
      const pettySpent = sitePayments
        .filter((p) => p.category === 'kharcha')
        .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

      const totalSpent = materialSpent + labourSpent + thikedarSpent + pettySpent;
      const percentCollected = contractBooking > 0 ? Math.round((clientCashReceived / contractBooking) * 100) : 0;
      const percentBudgetUsed = targetBudget > 0 ? Math.round((totalSpent / targetBudget) * 100) : 0;
      const netPosition = clientCashReceived - totalSpent;
      const isPositive = netPosition >= 0;

      return {
        site,
        code,
        clientName,
        projectSize,
        tradeCategory,
        contractBooking,
        targetBudget,
        clientCashReceived,
        percentCollected,
        materialSpent,
        labourSpent,
        thikedarSpent,
        pettySpent,
        totalSpent,
        percentBudgetUsed,
        netPosition,
        isPositive,
      };
    });
  }, [sites, payments, attendanceRecords, workerRateMap]);

  // Filtered by search query
  const filteredMetrics = useMemo(() => {
    if (!searchQuery.trim()) return siteMetrics;
    const q = searchQuery.toLowerCase();
    return siteMetrics.filter(
      (m) =>
        m.site.name.toLowerCase().includes(q) ||
        m.code.toLowerCase().includes(q) ||
        m.clientName.toLowerCase().includes(q) ||
        m.tradeCategory.toLowerCase().includes(q)
    );
  }, [siteMetrics, searchQuery]);

  // Overall financial sums across all active sites
  const overallTotals = useMemo(() => {
    return siteMetrics.reduce(
      (acc, m) => {
        acc.collected += m.clientCashReceived;
        acc.spent += m.totalSpent;
        acc.contractTotal += m.contractBooking;
        acc.targetBudgetTotal += m.targetBudget;
        acc.netFreeCash += m.netPosition;
        return acc;
      },
      { collected: 0, spent: 0, contractTotal: 0, targetBudgetTotal: 0, netFreeCash: 0 }
    );
  }, [siteMetrics]);

  // 1. Record Milestone Receipt Submission
  const handleMilestoneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!milestoneSite) return;
    const amount = parseFloat(milestoneAmount);
    if (isNaN(amount) || amount <= 0) {
      alert('Please enter a valid milestone amount.');
      return;
    }

    setSubmittingMilestone(true);
    try {
      const currentReceived = typeof milestoneSite.clientCashReceived === 'number' ? milestoneSite.clientCashReceived : 0;
      const newCashReceived = currentReceived + amount;

      await SitesService.updateSite(milestoneSite.id, {
        clientCashReceived: newCashReceived,
      });

      // Also record in payment ledger as milestone receipt note for audit trail
      await PaymentLedgerService.recordPayment({
        paidTo: `Client: ${milestoneSite.clientName || milestoneSite.name}`,
        siteId: milestoneSite.id,
        siteName: milestoneSite.name,
        amount: amount,
        category: 'other',
        paymentMethod: milestoneMethod as PaymentMethod,
        paymentDate: milestoneDate || getTodayDateString(),
        notes: `Client Milestone Receipt: ${milestoneNotes || 'Milestone payment received'}`,
        recordedBy: 'Admin (Milestone Receipt)',
      });

      setMilestoneSite(null);
      setMilestoneAmount('');
      setMilestoneNotes('');
      await loadData();
    } catch (err: any) {
      console.error('Error recording milestone receipt:', err);
      alert(`Failed to record milestone: ${err?.message || 'Server error'}`);
    } finally {
      setSubmittingMilestone(false);
    }
  };

  // 2. Record Site Expense Submission
  const handleExpenseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expenseSite) return;
    const amount = parseFloat(expenseAmount);
    if (isNaN(amount) || amount <= 0) {
      alert('Please enter a valid expense amount.');
      return;
    }

    setSubmittingExpense(true);
    try {
      const categoryMap: Record<string, PaymentCategory> = {
        material: 'material',
        wage: 'wage',
        contractor: 'equipment',
        petty: 'kharcha',
      };

      await PaymentLedgerService.recordPayment({
        paidTo: expensePaidTo.trim() || 'Site Expense Recipient',
        siteId: expenseSite.id,
        siteName: expenseSite.name,
        amount,
        category: categoryMap[expenseCategory] || 'material',
        paymentMethod: expenseMethod,
        paymentDate: expenseDate || getTodayDateString(),
        notes: expenseNotes.trim(),
        recordedBy: 'Site In-charge / Admin',
      });

      setExpenseSite(null);
      setExpenseAmount('');
      setExpensePaidTo('');
      setExpenseNotes('');
      await loadData();
    } catch (err: any) {
      console.error('Error recording site expense:', err);
      alert(`Failed to record expense: ${err?.message || 'Server error'}`);
    } finally {
      setSubmittingExpense(false);
    }
  };

  // 3. Edit Site Budget Configuration Submission
  const handleOpenEditBudget = (m: SiteFinancialMetric) => {
    setEditBudgetSite(m.site);
    setEditCode(m.code);
    setEditClientName(m.clientName);
    setEditProjectSize(m.projectSize);
    setEditTradeCategory(m.tradeCategory);
    setEditBookingAmount(String(m.contractBooking));
    setEditTargetBudget(String(m.targetBudget));
    setEditCashReceived(String(m.clientCashReceived));
  };

  const handleEditBudgetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editBudgetSite) return;

    setSubmittingEditBudget(true);
    try {
      await SitesService.updateSite(editBudgetSite.id, {
        code: editCode.trim(),
        clientName: editClientName.trim(),
        projectSize: editProjectSize.trim(),
        tradeCategory: editTradeCategory.trim(),
        contractBookingAmount: parseFloat(editBookingAmount) || 0,
        targetBudget: parseFloat(editTargetBudget) || 0,
        clientCashReceived: parseFloat(editCashReceived) || 0,
      });

      setEditBudgetSite(null);
      await loadData();
    } catch (err: any) {
      console.error('Error updating site budget:', err);
      alert(`Failed to update budget: ${err?.message || 'Server error'}`);
    } finally {
      setSubmittingEditBudget(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Top Navigation Sub-Tab Bar - Matching Screenshot Layout */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm px-4 pt-3 pb-0">
        <div className="flex items-center space-x-6 overflow-x-auto border-b border-slate-200" aria-label="Khata Tabs">
          <Link
            href="/payments?tab=ledger"
            className="pb-3 px-1 text-xs font-bold border-b-2 border-transparent text-slate-500 hover:text-slate-800 flex items-center gap-2 transition-all shrink-0"
          >
            <Receipt className="w-4 h-4 text-slate-400" />
            <span>Cash Flow Ledger ({payments.length})</span>
          </Link>

          <button
            className="pb-3 px-1 text-xs font-bold border-b-2 border-blue-600 text-blue-600 flex items-center gap-2 transition-all shrink-0"
          >
            <TrendingUp className="w-4 h-4 text-blue-600" />
            <span>Site Budget &amp; P&amp;L</span>
          </button>

          <Link
            href="/payments?tab=vendors"
            className="pb-3 px-1 text-xs font-bold border-b-2 border-transparent text-slate-500 hover:text-slate-800 flex items-center gap-2 transition-all shrink-0"
          >
            <Store className="w-4 h-4 text-amber-500" />
            <span>Material &amp; Vendor Khata</span>
          </Link>

          <Link
            href="/tasks"
            className="pb-3 px-1 text-xs font-bold border-b-2 border-transparent text-slate-500 hover:text-slate-800 flex items-center gap-2 transition-all shrink-0"
          >
            <HardHat className="w-4 h-4 text-slate-500" />
            <span>Subcontractors &amp; Debris</span>
          </Link>

          <Link
            href="/payments?tab=attendance"
            className="pb-3 px-1 text-xs font-bold border-b-2 border-transparent text-slate-500 hover:text-slate-800 flex items-center gap-2 transition-all shrink-0"
          >
            <Users className="w-4 h-4 text-indigo-500" />
            <span>Labour Wages &amp; Cash</span>
          </Link>

          <Link
            href="/payments?tab=consolidated"
            className="pb-3 px-1 text-xs font-bold border-b-2 border-transparent text-slate-500 hover:text-slate-800 flex items-center gap-2 transition-all shrink-0"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
            <span>Cash Flow Forecast</span>
          </Link>
        </div>
      </div>

      {/* 2. Top Summary KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
        <div className="bg-white rounded-xl border border-slate-200/80 p-3.5 shadow-sm">
          <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider block">COLLECTED</span>
          <p className="text-lg font-black text-emerald-600 mt-1">₹{formatLakhsCr(overallTotals.collected)}</p>
          <span className="text-[10px] text-slate-400 font-medium">From Clients</span>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 p-3.5 shadow-sm">
          <span className="text-[10px] font-bold text-red-500 uppercase tracking-wider block">MATERIALS, LABOUR &amp; DEBRIS</span>
          <p className="text-lg font-black text-red-500 mt-1">₹{formatLakhsCr(overallTotals.spent)}</p>
          <span className="text-[10px] text-slate-400 font-medium">Total Site Burn</span>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 p-3.5 shadow-sm">
          <span className="text-[10px] font-bold text-blue-600 uppercase tracking-wider block">FREE OPERATING CASH</span>
          <p className={`text-lg font-black mt-1 ${overallTotals.netFreeCash >= 0 ? 'text-blue-600' : 'text-amber-600'}`}>
            ₹{formatLakhsCr(Math.abs(overallTotals.netFreeCash))}
          </p>
          <span className="text-[10px] text-slate-400 font-medium">{overallTotals.netFreeCash >= 0 ? 'Net Positive' : 'Working Capital Deficit'}</span>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 p-3.5 shadow-sm">
          <span className="text-[10px] font-bold text-indigo-600 uppercase tracking-wider block">CONTRACT VALUE</span>
          <p className="text-lg font-black text-indigo-600 mt-1">₹{formatLakhsCr(overallTotals.contractTotal)}</p>
          <span className="text-[10px] text-slate-400 font-medium">All Booked Sites</span>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 p-3.5 shadow-sm">
          <span className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block">PENDING CONTRACT</span>
          <p className="text-lg font-black text-slate-800 mt-1">₹{formatLakhsCr(Math.max(0, overallTotals.contractTotal - overallTotals.collected))}</p>
          <span className="text-[10px] text-slate-400 font-medium">Future Milestones</span>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 p-3.5 shadow-sm">
          <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider block">ACTIVE SITES</span>
          <p className="text-lg font-black text-slate-900 mt-1">{sites.length} Projects</p>
          <span className="text-[10px] text-slate-400 font-medium">Managed in Averox</span>
        </div>
      </div>

      {/* 3. Section Banner Header matching screenshot */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
              Site-Wise Budget &amp; Cash P&amp;L Analysis
            </h2>
            <p className="text-xs text-slate-500 mt-1 font-medium">
              Track whether each of your {sites.length} sites is cash-positive (self-funded by client milestones) or burning your own capital.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3" />
              <input
                type="text"
                placeholder="Filter site code or client..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-600 w-52 sm:w-64"
              />
            </div>

            <button
              onClick={loadData}
              disabled={loading}
              className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 transition-all"
              title="Refresh Data"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </div>

      {/* 4. Individual Site Cards */}
      {loading ? (
        <div className="py-16 text-center text-xs text-slate-500 animate-pulse bg-white rounded-2xl border border-slate-200">
          Loading site budget &amp; cash burn metrics...
        </div>
      ) : filteredMetrics.length === 0 ? (
        <div className="py-16 text-center bg-white rounded-2xl border border-slate-200 p-8 space-y-3">
          <Building2 className="w-10 h-10 text-slate-300 mx-auto" />
          <h3 className="text-sm font-bold text-slate-700">No Construction Sites Found</h3>
          <p className="text-xs text-slate-500">Add sites in the Sites section to begin tracking live budget and cash P&amp;L.</p>
        </div>
      ) : (
        <div className="space-y-5">
          {filteredMetrics.map((m) => (
            <div
              key={m.site.id}
              className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 space-y-6 hover:border-slate-300 transition-all"
            >
              {/* Top Row: Site Pill + Trade Category Badge + Edit Button */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {/* Location / Code Pill */}
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-50/80 text-blue-700 border border-blue-200/80">
                      <span>📍</span>
                      <span className="font-extrabold uppercase">{m.code}</span>
                      <span className="text-blue-400">•</span>
                      <span>{m.site.name}</span>
                    </span>

                    {/* Trade Category Badge */}
                    <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold text-blue-700 bg-blue-50/50 border border-blue-200">
                      {m.tradeCategory}
                    </span>
                  </div>

                  {/* Subtitle */}
                  <p className="text-xs text-slate-500 mt-2 font-medium">
                    Client: <span className="font-bold text-slate-800">{m.clientName}</span> •{' '}
                    <span>{m.projectSize}</span>
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleOpenEditBudget(m)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 hover:text-slate-900 text-xs font-semibold transition-all"
                    title="Edit Contract & Budget Settings"
                  >
                    <Pencil className="w-3 h-3 text-slate-400" />
                    <span>Edit Budget</span>
                  </button>
                </div>
              </div>

              {/* 4 KPI Columns - Total Contract, Client Cash Received, Total Spent, Net Position */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-slate-100">
                {/* 1. Total Contract Booking */}
                <div>
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                    TOTAL CONTRACT BOOKING
                  </span>
                  <div className="text-2xl font-black text-slate-900 mt-1">
                    ₹{m.contractBooking.toLocaleString('en-IN')}
                  </div>
                  <span className="text-xs text-slate-400 font-medium block mt-0.5">
                    Target Budget: ₹{formatLakhsCr(m.targetBudget)}
                  </span>
                </div>

                {/* 2. Client Cash Received */}
                <div>
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                    CLIENT CASH RECEIVED
                  </span>
                  <div className="text-2xl font-black text-emerald-600 mt-1">
                    ₹{m.clientCashReceived.toLocaleString('en-IN')}
                  </div>
                  <span className="text-xs text-slate-500 font-medium block mt-0.5">
                    {m.percentCollected}% Milestone Collected
                  </span>
                </div>

                {/* 3. Total Spent to Date */}
                <div>
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                    TOTAL SPENT TO DATE
                  </span>
                  <div className="text-2xl font-black text-red-500 mt-1">
                    ₹{m.totalSpent.toLocaleString('en-IN')}
                  </div>
                  <span className="text-xs text-slate-500 font-medium block mt-0.5">
                    {m.percentBudgetUsed}% of Budget Used
                  </span>
                </div>

                {/* 4. Current Cash Net Position */}
                <div>
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                    CURRENT CASH NET POSITION
                  </span>
                  <div className={`text-2xl font-black mt-1 ${m.isPositive ? 'text-blue-600' : 'text-amber-600'}`}>
                    ₹{m.netPosition.toLocaleString('en-IN')}
                  </div>
                  <div className="flex items-center gap-1 mt-0.5">
                    {m.isPositive ? (
                      <span className="text-xs font-bold text-emerald-600 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>✓ Cash Positive (Healthy)</span>
                      </span>
                    ) : (
                      <span className="text-xs font-bold text-red-600 inline-flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>⚠️ Capital Burn Alert</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Cost Burn Breakdown for This Site */}
              <div className="bg-slate-50/80 rounded-xl p-4 border border-slate-100">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-3">
                  COST BURN BREAKDOWN FOR THIS SITE:
                </span>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div>
                    <span className="text-xs text-slate-500 block">Material Purchases</span>
                    <span className="text-base font-extrabold text-slate-800 block mt-0.5">
                      ₹{m.materialSpent.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-slate-500 block">Labour &amp; Mistry Wages</span>
                      <span className="text-[9px] font-bold px-1 rounded bg-blue-100/70 text-blue-700">Rates</span>
                    </div>
                    <span className="text-base font-extrabold text-slate-800 block mt-0.5">
                      ₹{m.labourSpent.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 block">Thikedars (Ceiling/Polish)</span>
                    <span className="text-base font-extrabold text-slate-800 block mt-0.5">
                      ₹{m.thikedarSpent.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 block">Site Petty &amp; Debris</span>
                    <span className="text-base font-extrabold text-slate-800 block mt-0.5">
                      ₹{m.pettySpent.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  onClick={() => {
                    setMilestoneSite(m.site);
                    setMilestoneAmount('');
                    setMilestoneNotes('');
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold transition-all shadow-sm active:scale-95"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>+ Record Milestone Receipt</span>
                </button>

                <button
                  onClick={() => {
                    setExpenseSite(m.site);
                    setExpenseAmount('');
                    setExpensePaidTo('');
                    setExpenseNotes('');
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold transition-all shadow-sm active:scale-95"
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  <span>+ Record Site Expense</span>
                </button>

                <Link
                  href={`/sites/${m.site.id}/attendance`}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-bold transition-all shadow-sm active:scale-95"
                >
                  <Receipt className="w-3.5 h-3.5 text-slate-400" />
                  <span>View Site Transactions</span>
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* MODAL 1: Record Milestone Receipt */}
      {milestoneSite && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-5 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider">
                  Client Milestone Inflow
                </span>
                <h3 className="text-base font-extrabold text-slate-900">
                  Record Milestone Receipt
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">{milestoneSite.name}</p>
              </div>
              <button
                onClick={() => setMilestoneSite(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleMilestoneSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Amount Received (₹) *
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-slate-400 font-bold text-sm">₹</span>
                  <input
                    type="number"
                    step="any"
                    required
                    min="1"
                    placeholder="e.g. 500000"
                    value={milestoneAmount}
                    onChange={(e) => setMilestoneAmount(e.target.value)}
                    className="w-full pl-8 pr-4 py-2 rounded-xl border border-slate-200 text-slate-900 text-sm font-bold focus:outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Date Received *
                  </label>
                  <input
                    type="date"
                    required
                    value={milestoneDate}
                    onChange={(e) => setMilestoneDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Payment Mode
                  </label>
                  <select
                    value={milestoneMethod}
                    onChange={(e) => setMilestoneMethod(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:border-emerald-600"
                  >
                    <option value="bank_transfer">Bank / NEFT / RTGS</option>
                    <option value="cheque">Cheque</option>
                    <option value="gpay">UPI / GPay</option>
                    <option value="cash">Cash</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Milestone Description / Invoice Ref
                </label>
                <input
                  type="text"
                  placeholder="e.g. Slab 2 Completed Milestone 25%"
                  value={milestoneNotes}
                  onChange={(e) => setMilestoneNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setMilestoneSite(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingMilestone}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-md transition-all disabled:opacity-50"
                >
                  {submittingMilestone ? 'Recording...' : 'Save Milestone Receipt'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Record Site Expense */}
      {expenseSite && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-5 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <span className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">
                  Site Expense Outflow
                </span>
                <h3 className="text-base font-extrabold text-slate-900">
                  Record Site Expense
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">{expenseSite.name}</p>
              </div>
              <button
                onClick={() => setExpenseSite(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleExpenseSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Expense Cost Category *
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setExpenseCategory('material')}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold text-left transition-all ${
                      expenseCategory === 'material'
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    📦 Material Purchases
                  </button>
                  <button
                    type="button"
                    onClick={() => setExpenseCategory('wage')}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold text-left transition-all ${
                      expenseCategory === 'wage'
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    👷 Labour / Wages
                  </button>
                  <button
                    type="button"
                    onClick={() => setExpenseCategory('contractor')}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold text-left transition-all ${
                      expenseCategory === 'contractor'
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    🔨 Thikedars (Polish/Ceiling)
                  </button>
                  <button
                    type="button"
                    onClick={() => setExpenseCategory('petty')}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold text-left transition-all ${
                      expenseCategory === 'petty'
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    🚛 Site Petty &amp; Debris
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Expense Amount (₹) *
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-slate-400 font-bold text-sm">₹</span>
                  <input
                    type="number"
                    step="any"
                    required
                    min="1"
                    placeholder="e.g. 25000"
                    value={expenseAmount}
                    onChange={(e) => setExpenseAmount(e.target.value)}
                    className="w-full pl-8 pr-4 py-2 rounded-xl border border-slate-200 text-slate-900 text-sm font-bold focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Paid To / Vendor Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Aggarwal Hardware"
                    value={expensePaidTo}
                    onChange={(e) => setExpensePaidTo(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:border-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Payment Method
                  </label>
                  <select
                    value={expenseMethod}
                    onChange={(e) => setExpenseMethod(e.target.value as PaymentMethod)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:border-blue-600"
                  >
                    <option value="gpay">GPay / UPI</option>
                    <option value="bank_transfer">Bank Transfer / NEFT</option>
                    <option value="cash">Cash</option>
                    <option value="cheque">Cheque</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Payment Date
                  </label>
                  <input
                    type="date"
                    required
                    value={expenseDate}
                    onChange={(e) => setExpenseDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:border-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Bill / Voucher Notes
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 50 bags cement"
                    value={expenseNotes}
                    onChange={(e) => setExpenseNotes(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setExpenseSite(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingExpense}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold shadow-md transition-all disabled:opacity-50"
                >
                  {submittingExpense ? 'Saving...' : 'Record Site Expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: Edit Site Budget & Client Settings */}
      {editBudgetSite && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 space-y-5 animate-in fade-in zoom-in-95 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <span className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">
                  Site Configuration
                </span>
                <h3 className="text-base font-extrabold text-slate-900">
                  Edit Site Budget &amp; Contract Details
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">{editBudgetSite.name}</p>
              </div>
              <button
                onClick={() => setEditBudgetSite(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleEditBudgetSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Project Code
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. CYBER-8"
                    value={editCode}
                    onChange={(e) => setEditCode(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-900 focus:outline-none focus:border-blue-600 uppercase"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Trade Category
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Carpentry & Woodwork"
                    value={editTradeCategory}
                    onChange={(e) => setEditTradeCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Client Name
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Nexus Global Tech"
                    value={editClientName}
                    onChange={(e) => setEditClientName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:border-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Project Scope / Size
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 8,500 sq ft turnkey"
                    value={editProjectSize}
                    onChange={(e) => setEditProjectSize(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Total Contract Booking Amount (₹)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-slate-400 font-bold text-sm">₹</span>
                  <input
                    type="number"
                    step="any"
                    required
                    placeholder="e.g. 7200000"
                    value={editBookingAmount}
                    onChange={(e) => setEditBookingAmount(e.target.value)}
                    className="w-full pl-8 pr-4 py-2 rounded-xl border border-slate-200 text-slate-900 text-sm font-bold focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Target Expense Budget (₹)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-2.5 text-slate-400 font-bold text-sm">₹</span>
                    <input
                      type="number"
                      step="any"
                      required
                      placeholder="e.g. 5400000"
                      value={editTargetBudget}
                      onChange={(e) => setEditTargetBudget(e.target.value)}
                      className="w-full pl-8 pr-4 py-2 rounded-xl border border-slate-200 text-slate-900 text-xs font-bold focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Client Cash Received (₹)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-2.5 text-slate-400 font-bold text-sm">₹</span>
                    <input
                      type="number"
                      step="any"
                      required
                      placeholder="e.g. 1800000"
                      value={editCashReceived}
                      onChange={(e) => setEditCashReceived(e.target.value)}
                      className="w-full pl-8 pr-4 py-2 rounded-xl border border-slate-200 text-slate-900 text-xs font-bold focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditBudgetSite(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingEditBudget}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold shadow-md transition-all disabled:opacity-50"
                >
                  {submittingEditBudget ? 'Saving...' : 'Update Site Budget'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
