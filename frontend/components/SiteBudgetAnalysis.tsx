'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import {
  Building2,
  Plus,
  ArrowUpRight,
  TrendingUp,
  Receipt,
  Users,
  CheckCircle2,
  AlertTriangle,
  Pencil,
  X,
  RefreshCw,
  Search,
  FileSpreadsheet,
  Package,
  Truck,
  Trash2,
} from 'lucide-react';
import { SitesService } from '@/services/sites.service';
import { PaymentLedgerService } from '@/services/payment-ledger.service';
import { AttendanceService } from '@/services/attendance.service';
import { WorkersService } from '@/services/workers.service';
import { SiteMaterialsService } from '@/services/site-materials.service';
import { getTodayDateString } from '@/lib/formatters';
import type { Site } from '@/types/site';
import type { PaymentLedgerEntry, PaymentCategory, PaymentMethod } from '@/types/payment';
import type { AttendanceRecord } from '@/types/attendance';
import type { Worker } from '@/types/worker';
import type { SiteMaterialInward } from '@/types/material';

interface SiteFinancialMetric {
  site: Site;
  code: string;
  clientName: string | null;
  projectSize: string | null;
  tradeCategory: string | null;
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
  netPosition: number;
  status: 'no_financials' | 'self_funded' | 'healthy_surplus' | 'burn_alert';
  shiftCount: number;
  uniqueWorkerCount: number;
  materialInwardsCount: number;
  materialInwardTotal: number;
  recentInwards: SiteMaterialInward[];
}

const formatLakhsCr = (amount: number): string => {
  if (isNaN(amount) || amount === 0) return '0.00 L';
  if (amount >= 10000000) {
    return `${(amount / 10000000).toFixed(2)} Cr`;
  }
  return `${(amount / 100000).toFixed(2)} L`;
};

export default function SiteBudgetAnalysis() {
  const [activeSubTab, setActiveSubTab] = useState<'budget' | 'material_imports' | 'forecast'>('budget');
  const [forecastHorizon, setForecastHorizon] = useState<'7_days' | '15_days' | '30_days'>('30_days');
  const [loading, setLoading] = useState<boolean>(true);
  const [sites, setSites] = useState<Site[]>([]);
  const [payments, setPayments] = useState<PaymentLedgerEntry[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [materialInwards, setMaterialInwards] = useState<SiteMaterialInward[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Material Imports Tab Filter State
  const [filterMaterialSiteId, setFilterMaterialSiteId] = useState<string>('all');
  const [filterMaterialDate, setFilterMaterialDate] = useState<string>('');
  const [materialSearchQuery, setMaterialSearchQuery] = useState<string>('');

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

  // Material Inward Modal State
  const [showMaterialModal, setShowMaterialModal] = useState<boolean>(false);
  const [inwardSiteId, setInwardSiteId] = useState<string>('');
  const [inwardMaterialName, setInwardMaterialName] = useState<string>('');
  const [inwardCategory, setInwardCategory] = useState<string>('Cement & Aggregates');
  const [inwardQuantity, setInwardQuantity] = useState<string>('');
  const [inwardAmount, setInwardAmount] = useState<string>('');
  const [inwardVendorName, setInwardVendorName] = useState<string>('');
  const [inwardChallanNo, setInwardChallanNo] = useState<string>('');
  const [inwardVehicleNo, setInwardVehicleNo] = useState<string>('');
  const [inwardReceivedBy, setInwardReceivedBy] = useState<string>('');
  const [inwardPaymentStatus, setInwardPaymentStatus] = useState<'paid' | 'credit' | 'partial'>('paid');
  const [inwardDate, setInwardDate] = useState<string>(getTodayDateString());
  const [inwardNotes, setInwardNotes] = useState<string>('');
  const [submittingMaterial, setSubmittingMaterial] = useState<boolean>(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [sitesData, paymentsData, attendanceData, workersData, materialsData] = await Promise.all([
        SitesService.getSites(),
        PaymentLedgerService.getPayments(),
        AttendanceService.getAttendanceRecords(),
        WorkersService.getWorkers(),
        SiteMaterialsService.getMaterialInwards(),
      ]);
      setSites(sitesData);
      setPayments(paymentsData);
      setAttendanceRecords(attendanceData);
      setWorkers(workersData);
      setMaterialInwards(materialsData);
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
      if (w.workerCode) {
        map.set(w.workerCode, typeof w.dailyRate === 'number' ? w.dailyRate : 0);
      }
    });
    return map;
  }, [workers]);

  // Compute metrics per site - 100% from actual database records (Zero dummy fallbacks)
  const siteMetrics: SiteFinancialMetric[] = useMemo(() => {
    return sites.map((site) => {
      // 1. Contract & Client Meta from Firestore
      const code = site.code?.trim() || site.name.slice(0, 10).toUpperCase();
      const clientName = site.clientName?.trim() || null;
      const projectSize = site.projectSize?.trim() || null;
      const tradeCategory = site.tradeCategory?.trim() || null;
      const contractBooking = typeof site.contractBookingAmount === 'number' && site.contractBookingAmount > 0
        ? site.contractBookingAmount
        : 0;
      const targetBudget = typeof site.targetBudget === 'number' && site.targetBudget > 0
        ? site.targetBudget
        : 0;
      const clientCashReceived = typeof site.clientCashReceived === 'number' && site.clientCashReceived > 0
        ? site.clientCashReceived
        : 0;

      // 2. Filter payments recorded for this site
      const sitePayments = payments.filter((p) => {
        if (p.siteId && p.siteId === site.id) return true;
        if (p.siteName && p.siteName.trim().toLowerCase() === site.name.trim().toLowerCase()) return true;
        return false;
      });

      // 3. Material Inwards for this site (from siteMaterialInward)
      const siteInwards = materialInwards.filter((m) => {
        if (m.siteId && m.siteId === site.id) return true;
        if (m.siteName && m.siteName.trim().toLowerCase() === site.name.trim().toLowerCase()) return true;
        return false;
      });

      const materialInwardTotal = siteInwards.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);

      // Ledger material & vendor payments
      const ledgerMaterialSpent = sitePayments
        .filter((p) => p.category === 'material' || p.category === 'vendor')
        .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

      // Material cost reflects material inward challans + direct material payments
      const materialSpent = Math.max(materialInwardTotal, ledgerMaterialSpent);

      // 4. Labour Wages: Worker-specific attendance calculation (hajri * worker.dailyRate)
      const siteAttendance = attendanceRecords.filter((a) => a.siteId === site.id);
      const uniqueWorkers = new Set(siteAttendance.map((a) => a.workerId));

      const attendanceLabourWages = siteAttendance.reduce((sum, a) => {
        const rate = workerRateMap.get(a.workerId) || 0;
        const hajri = typeof a.hajri === 'number' ? a.hajri : 0;
        return sum + Math.round(hajri * rate);
      }, 0);

      const paymentLabourWages = sitePayments
        .filter((p) => p.category === 'wage' || p.category === 'advance')
        .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

      const labourSpent = Math.max(attendanceLabourWages, paymentLabourWages);

      // 5. Thikedars (Equipment / Polish / Subcontractor / Other)
      const thikedarSpent = sitePayments
        .filter((p) => p.category === 'equipment' || p.category === 'other')
        .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

      // 6. Site Petty & Debris (Kharcha / Miscellaneous)
      const pettySpent = sitePayments
        .filter((p) => p.category === 'kharcha' || p.category === 'deduction')
        .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

      // 7. Totals & Net Financial Position
      const totalSpent = materialSpent + labourSpent + thikedarSpent + pettySpent;
      const percentCollected = contractBooking > 0 ? Math.round((clientCashReceived / contractBooking) * 100) : 0;
      const percentBudgetUsed = targetBudget > 0 ? Math.round((totalSpent / targetBudget) * 100) : 0;
      const netPosition = clientCashReceived - totalSpent;

      let status: 'no_financials' | 'self_funded' | 'healthy_surplus' | 'burn_alert' = 'no_financials';
      if (clientCashReceived === 0 && totalSpent === 0) {
        status = 'no_financials';
      } else if (clientCashReceived === 0 && totalSpent > 0) {
        status = 'self_funded';
      } else if (clientCashReceived > 0 && netPosition >= 0) {
        status = 'healthy_surplus';
      } else {
        status = 'burn_alert';
      }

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
        status,
        shiftCount: siteAttendance.length,
        uniqueWorkerCount: uniqueWorkers.size,
        materialInwardsCount: siteInwards.length,
        materialInwardTotal,
        recentInwards: siteInwards.slice(0, 3),
      };
    });
  }, [sites, payments, attendanceRecords, workerRateMap, materialInwards]);

  // Filtered metrics for budget view
  const filteredMetrics = useMemo(() => {
    if (!searchQuery.trim()) return siteMetrics;
    const q = searchQuery.toLowerCase();
    return siteMetrics.filter(
      (m) =>
        m.site.name.toLowerCase().includes(q) ||
        m.code.toLowerCase().includes(q) ||
        (m.clientName && m.clientName.toLowerCase().includes(q)) ||
        (m.tradeCategory && m.tradeCategory.toLowerCase().includes(q))
    );
  }, [siteMetrics, searchQuery]);

  // Overall financial sums across all real sites
  const overallTotals = useMemo(() => {
    return siteMetrics.reduce(
      (acc, m) => {
        acc.collected += m.clientCashReceived;
        acc.spent += m.totalSpent;
        acc.contractTotal += m.contractBooking;
        acc.targetBudgetTotal += m.targetBudget;
        acc.netFreeCash += m.netPosition;
        acc.labourTotal += m.labourSpent;
        acc.materialTotal += m.materialSpent;
        return acc;
      },
      { collected: 0, spent: 0, contractTotal: 0, targetBudgetTotal: 0, netFreeCash: 0, labourTotal: 0, materialTotal: 0 }
    );
  }, [siteMetrics]);

  // Filtered list of material inwards for "Material Imports" tab
  const filteredMaterialInwards = useMemo(() => {
    let list = [...materialInwards];

    if (filterMaterialSiteId !== 'all') {
      list = list.filter((m) => m.siteId === filterMaterialSiteId);
    }

    if (filterMaterialDate) {
      list = list.filter((m) => m.date === filterMaterialDate);
    }

    if (materialSearchQuery.trim()) {
      const q = materialSearchQuery.toLowerCase();
      list = list.filter(
        (m) =>
          m.materialName.toLowerCase().includes(q) ||
          m.vendorName.toLowerCase().includes(q) ||
          m.siteName.toLowerCase().includes(q) ||
          (m.challanNumber && m.challanNumber.toLowerCase().includes(q)) ||
          (m.vehicleNumber && m.vehicleNumber.toLowerCase().includes(q))
      );
    }

    return list;
  }, [materialInwards, filterMaterialSiteId, filterMaterialDate, materialSearchQuery]);

  // Material summary metrics
  const materialTotals = useMemo(() => {
    const todayStr = getTodayDateString();
    const todayTotal = materialInwards
      .filter((m) => m.date === todayStr)
      .reduce((sum, m) => sum + (Number(m.amount) || 0), 0);
    const overallTotal = materialInwards.reduce((sum, m) => sum + (Number(m.amount) || 0), 0);
    const sitesWithMaterial = new Set(materialInwards.map((m) => m.siteId)).size;

    return {
      todayTotal,
      overallTotal,
      totalCount: materialInwards.length,
      sitesSupplied: sitesWithMaterial,
    };
  }, [materialInwards]);

  // Cash Flow Forecast calculations based on active workforce and historical site burn
  const forecastData = useMemo(() => {
    const horizonDays = forecastHorizon === '7_days' ? 7 : forecastHorizon === '15_days' ? 15 : 30;

    const siteForecasts = siteMetrics.map((m) => {
      // 1. Daily labour burn rate from real attendance
      const siteAttendance = attendanceRecords.filter((a) => a.siteId === m.site.id);
      const distinctAttendanceDates = new Set(siteAttendance.map((a) => a.date)).size;
      const avgDailyLabour = distinctAttendanceDates > 0
        ? Math.round(m.labourSpent / distinctAttendanceDates)
        : m.shiftCount > 0
          ? Math.round(m.labourSpent / Math.max(1, m.shiftCount))
          : 0;

      // 2. Daily material burn rate from real material inwards
      const siteInwards = materialInwards.filter((inw) => inw.siteId === m.site.id);
      const distinctMaterialDates = new Set(siteInwards.map((inw) => inw.date)).size;
      const avgDailyMaterial = distinctMaterialDates > 0
        ? Math.round(m.materialInwardTotal / distinctMaterialDates)
        : 0;

      const dailyBurn = avgDailyLabour + avgDailyMaterial;
      const projectedLabour = avgDailyLabour * horizonDays;
      const projectedMaterial = avgDailyMaterial * horizonDays;
      const projectedTotalOutflow = dailyBurn * horizonDays;

      const pendingContractReceivable = Math.max(0, m.contractBooking - m.clientCashReceived);

      // Estimated completion cost and margin
      const totalEstimatedCostAtCompletion = m.totalSpent + projectedTotalOutflow;
      const estimatedFinalMargin = m.contractBooking > 0 ? m.contractBooking - totalEstimatedCostAtCompletion : 0;
      const marginPercent = m.contractBooking > 0 ? Math.round((estimatedFinalMargin / m.contractBooking) * 100) : 0;

      return {
        ...m,
        avgDailyLabour,
        avgDailyMaterial,
        dailyBurn,
        projectedLabour,
        projectedMaterial,
        projectedTotalOutflow,
        pendingContractReceivable,
        totalEstimatedCostAtCompletion,
        estimatedFinalMargin,
        marginPercent,
      };
    });

    const totalDailyBurn = siteForecasts.reduce((sum, s) => sum + s.dailyBurn, 0);
    const totalProjectedLabour = siteForecasts.reduce((sum, s) => sum + s.projectedLabour, 0);
    const totalProjectedMaterial = siteForecasts.reduce((sum, s) => sum + s.projectedMaterial, 0);
    const totalProjectedOutflow = siteForecasts.reduce((sum, s) => sum + s.projectedTotalOutflow, 0);
    const totalPendingReceivables = siteForecasts.reduce((sum, s) => sum + s.pendingContractReceivable, 0);

    const runwayDays = totalDailyBurn > 0 && overallTotals.netFreeCash > 0
      ? Math.round(overallTotals.netFreeCash / totalDailyBurn)
      : 0;

    return {
      horizonDays,
      siteForecasts,
      totalDailyBurn,
      totalProjectedLabour,
      totalProjectedMaterial,
      totalProjectedOutflow,
      totalPendingReceivables,
      runwayDays,
    };
  }, [siteMetrics, attendanceRecords, materialInwards, forecastHorizon, overallTotals.netFreeCash]);

  // Quick Open Inward Modal for specific site
  const handleOpenMaterialModal = (targetSite?: Site) => {
    if (targetSite) {
      setInwardSiteId(targetSite.id);
    } else if (sites.length > 0 && sites[0]) {
      setInwardSiteId(sites[0].id);
    }
    setInwardMaterialName('');
    setInwardQuantity('');
    setInwardAmount('');
    setInwardVendorName('');
    setInwardChallanNo('');
    setInwardVehicleNo('');
    setInwardReceivedBy('');
    setInwardPaymentStatus('paid');
    setInwardDate(getTodayDateString());
    setInwardNotes('');
    setShowMaterialModal(true);
  };

  // Submit Material Inward
  const handleMaterialInwardSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const selectedSite = sites.find((s) => s.id === inwardSiteId);
    if (!selectedSite) {
      alert('Please select a construction site.');
      return;
    }
    const amountNum = parseFloat(inwardAmount);
    if (isNaN(amountNum) || amountNum <= 0) {
      alert('Please enter a valid material amount.');
      return;
    }
    if (!inwardMaterialName.trim()) {
      alert('Please enter the material item name.');
      return;
    }

    setSubmittingMaterial(true);
    try {
      await SiteMaterialsService.recordMaterialInward({
        siteId: selectedSite.id,
        siteName: selectedSite.name,
        date: inwardDate || getTodayDateString(),
        materialName: inwardMaterialName.trim(),
        category: inwardCategory,
        quantity: inwardQuantity.trim() || '1 Lot',
        amount: amountNum,
        vendorName: inwardVendorName.trim() || 'Direct Supplier',
        challanNumber: inwardChallanNo.trim(),
        vehicleNumber: inwardVehicleNo.trim(),
        receivedBy: inwardReceivedBy.trim(),
        paymentStatus: inwardPaymentStatus,
        notes: inwardNotes.trim(),
        syncToLedger: true,
      });

      setShowMaterialModal(false);
      await loadData();
    } catch (err: any) {
      console.error('Error saving material inward:', err);
      alert(`Failed to save material inward: ${err?.message || 'Server error'}`);
    } finally {
      setSubmittingMaterial(false);
    }
  };

  // Delete Material Inward
  const handleDeleteMaterialInward = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to delete material delivery "${name}"?`)) {
      return;
    }
    try {
      await SiteMaterialsService.deleteMaterialInward(id);
      await loadData();
    } catch (err: any) {
      console.error('Error deleting material inward:', err);
      alert(`Failed to delete: ${err?.message || 'Server error'}`);
    }
  };

  // 1. Record Milestone Receipt Submission (updates Firebase)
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
    setEditCode(m.site.code || '');
    setEditClientName(m.site.clientName || '');
    setEditProjectSize(m.site.projectSize || '');
    setEditTradeCategory(m.site.tradeCategory || '');
    setEditBookingAmount(m.site.contractBookingAmount ? String(m.site.contractBookingAmount) : '');
    setEditTargetBudget(m.site.targetBudget ? String(m.site.targetBudget) : '');
    setEditCashReceived(m.site.clientCashReceived ? String(m.site.clientCashReceived) : '');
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
      {/* 1. Top Navigation Sub-Tab Bar - Cleaned: Site Budget, Material Imports, Cash Flow Forecast */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm px-4 pt-3 pb-0">
        <div className="flex items-center space-x-6 overflow-x-auto border-b border-slate-200" aria-label="Khata Tabs">
          <button
            onClick={() => setActiveSubTab('budget')}
            className={`pb-3 px-1 text-xs font-bold border-b-2 flex items-center gap-2 transition-all shrink-0 ${
              activeSubTab === 'budget'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <TrendingUp className="w-4 h-4 text-blue-600" />
            <span>Site Budget &amp; P&amp;L</span>
          </button>

          <button
            onClick={() => setActiveSubTab('material_imports')}
            className={`pb-3 px-1 text-xs font-bold border-b-2 flex items-center gap-2 transition-all shrink-0 ${
              activeSubTab === 'material_imports'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Package className="w-4 h-4 text-amber-600" />
            <span>Material Imports ({materialInwards.length})</span>
          </button>

          <button
            onClick={() => setActiveSubTab('forecast')}
            className={`pb-3 px-1 text-xs font-bold border-b-2 flex items-center gap-2 transition-all shrink-0 ${
              activeSubTab === 'forecast'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            <span>Cash Flow Forecast</span>
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* VIEW A: SITE BUDGET & CASH P&L TAB */}
      {/* ========================================================================= */}
      {activeSubTab === 'budget' && (
        <div className="space-y-6">
          {/* Top Summary KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
            <div className="bg-white rounded-xl border border-slate-200/80 p-3.5 shadow-sm">
              <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider block">COLLECTED</span>
              <p className="text-lg font-black text-emerald-600 mt-1">
                {overallTotals.collected > 0 ? `₹${formatLakhsCr(overallTotals.collected)}` : '₹0'}
              </p>
              <span className="text-[10px] text-slate-400 font-medium">From Clients</span>
            </div>

            <div className="bg-white rounded-xl border border-slate-200/80 p-3.5 shadow-sm">
              <span className="text-[10px] font-bold text-red-500 uppercase tracking-wider block">TOTAL SITE OUTFLOW</span>
              <p className="text-lg font-black text-red-500 mt-1">
                {overallTotals.spent > 0 ? `₹${formatLakhsCr(overallTotals.spent)}` : '₹0'}
              </p>
              <span className="text-[10px] text-slate-400 font-medium">Materials, Labour &amp; Debris</span>
            </div>

            <div className="bg-white rounded-xl border border-slate-200/80 p-3.5 shadow-sm">
              <span className="text-[10px] font-bold text-blue-600 uppercase tracking-wider block">FREE OPERATING CASH</span>
              <p className={`text-lg font-black mt-1 ${overallTotals.netFreeCash >= 0 ? 'text-blue-600' : 'text-amber-600'}`}>
                {overallTotals.netFreeCash !== 0 ? `₹${formatLakhsCr(Math.abs(overallTotals.netFreeCash))}` : '₹0'}
              </p>
              <span className="text-[10px] text-slate-400 font-medium">
                {overallTotals.collected === 0 && overallTotals.spent === 0
                  ? 'No Cash Inflow Yet'
                  : overallTotals.netFreeCash >= 0
                    ? 'Client Funded Surplus'
                    : 'Self-Funded Burn'}
              </span>
            </div>

            <div className="bg-white rounded-xl border border-slate-200/80 p-3.5 shadow-sm">
              <span className="text-[10px] font-bold text-amber-600 uppercase tracking-wider block">MATERIAL INWARDS</span>
              <p className="text-lg font-black text-amber-600 mt-1">
                {overallTotals.materialTotal > 0 ? `₹${formatLakhsCr(overallTotals.materialTotal)}` : '₹0'}
              </p>
              <span className="text-[10px] text-slate-400 font-medium">{materialInwards.length} Shipments Logged</span>
            </div>

            <div className="bg-white rounded-xl border border-slate-200/80 p-3.5 shadow-sm">
              <span className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block">LABOUR LIABILITY</span>
              <p className="text-lg font-black text-slate-800 mt-1">
                {overallTotals.labourTotal > 0 ? `₹${formatLakhsCr(overallTotals.labourTotal)}` : '₹0'}
              </p>
              <span className="text-[10px] text-slate-400 font-medium">Worker Hajri Wages</span>
            </div>

            <div className="bg-white rounded-xl border border-slate-200/80 p-3.5 shadow-sm">
              <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider block">ACTIVE SITES</span>
              <p className="text-lg font-black text-slate-900 mt-1">{sites.length} Projects</p>
              <span className="text-[10px] text-slate-400 font-medium">Live in Averox</span>
            </div>
          </div>

          {/* Section Banner Header */}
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

              <div className="flex flex-wrap items-center gap-3">
                <button
                  onClick={() => handleOpenMaterialModal()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold shadow-sm transition-all active:scale-95"
                >
                  <Package className="w-3.5 h-3.5" />
                  <span>+ Inward Material</span>
                </button>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    placeholder="Filter site name or code..."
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

          {/* Individual Site Cards */}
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
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-50/80 text-blue-700 border border-blue-200/80">
                          <span>📍</span>
                          <span className="font-extrabold uppercase">{m.code}</span>
                          <span className="text-blue-400">•</span>
                          <span>{m.site.name}</span>
                        </span>

                        {m.tradeCategory ? (
                          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold text-blue-700 bg-blue-50/50 border border-blue-200">
                            {m.tradeCategory}
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium text-slate-500 bg-slate-50 border border-slate-200">
                            {m.shiftCount > 0 ? `${m.uniqueWorkerCount} Workers Active` : 'Active Site'}
                          </span>
                        )}

                        {m.materialInwardsCount > 0 && (
                          <button
                            onClick={() => {
                              setFilterMaterialSiteId(m.site.id);
                              setActiveSubTab('material_imports');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 hover:bg-amber-100 transition-colors"
                          >
                            <Package className="w-3 h-3 text-amber-600" />
                            <span>{m.materialInwardsCount} Material Inwards</span>
                          </button>
                        )}
                      </div>

                      {/* Subtitle: Client Name & Project Scope */}
                      <p className="text-xs text-slate-500 mt-2 font-medium">
                        Client:{' '}
                        {m.clientName ? (
                          <span className="font-bold text-slate-800">{m.clientName}</span>
                        ) : (
                          <span className="text-slate-400 italic font-normal">Not configured</span>
                        )}
                        {m.projectSize && <span> • {m.projectSize}</span>}
                        {m.site.address && <span className="text-slate-400"> ({m.site.address})</span>}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleOpenEditBudget(m)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 hover:text-slate-900 text-xs font-semibold transition-all shadow-sm"
                        title="Edit Contract & Budget Settings"
                      >
                        <Pencil className="w-3 h-3 text-slate-400" />
                        <span>{m.contractBooking > 0 ? 'Edit Budget' : 'Configure Budget'}</span>
                      </button>
                    </div>
                  </div>

                  {/* 4 KPI Columns */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-slate-100">
                    {/* 1. Total Contract Booking */}
                    <div>
                      <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                        TOTAL CONTRACT BOOKING
                      </span>
                      <div className="text-2xl font-black text-slate-900 mt-1">
                        {m.contractBooking > 0 ? `₹${m.contractBooking.toLocaleString('en-IN')}` : '₹0'}
                      </div>
                      <span className="text-xs text-slate-400 font-medium block mt-0.5">
                        {m.targetBudget > 0
                          ? `Target Budget: ₹${formatLakhsCr(m.targetBudget)}`
                          : m.contractBooking > 0
                            ? 'Target Budget: Unset'
                            : 'Contract Value Unset'}
                      </span>
                    </div>

                    {/* 2. Client Cash Received */}
                    <div>
                      <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                        CLIENT CASH RECEIVED
                      </span>
                      <div className="text-2xl font-black text-emerald-600 mt-1">
                        {m.clientCashReceived > 0 ? `₹${m.clientCashReceived.toLocaleString('en-IN')}` : '₹0'}
                      </div>
                      <span className="text-xs text-slate-500 font-medium block mt-0.5">
                        {m.clientCashReceived > 0 && m.contractBooking > 0
                          ? `${m.percentCollected}% Milestone Collected`
                          : m.clientCashReceived > 0
                            ? 'Milestone Collected'
                            : 'No Client Receipts Logged'}
                      </span>
                    </div>

                    {/* 3. Total Spent to Date */}
                    <div>
                      <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                        TOTAL SPENT TO DATE
                      </span>
                      <div className={`text-2xl font-black mt-1 ${m.totalSpent > 0 ? 'text-red-500' : 'text-slate-800'}`}>
                        ₹{m.totalSpent.toLocaleString('en-IN')}
                      </div>
                      <span className="text-xs text-slate-500 font-medium block mt-0.5">
                        {m.targetBudget > 0
                          ? `${m.percentBudgetUsed}% of Budget Used`
                          : m.totalSpent > 0
                            ? 'Actual Outflow to Date'
                            : 'No Expenses Logged Yet'}
                      </span>
                    </div>

                    {/* 4. Current Cash Net Position */}
                    <div>
                      <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                        CURRENT CASH NET POSITION
                      </span>
                      <div className={`text-2xl font-black mt-1 ${m.status === 'healthy_surplus'
                          ? 'text-blue-600'
                          : m.status === 'self_funded' || m.status === 'burn_alert'
                            ? 'text-amber-600'
                            : 'text-slate-600'
                        }`}>
                        {m.netPosition < 0 ? `-₹${Math.abs(m.netPosition).toLocaleString('en-IN')}` : `₹${m.netPosition.toLocaleString('en-IN')}`}
                      </div>
                      <div className="flex items-center gap-1 mt-0.5">
                        {m.status === 'healthy_surplus' && (
                          <span className="text-xs font-bold text-emerald-600 inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>✓ Cash Positive (Healthy)</span>
                          </span>
                        )}
                        {m.status === 'self_funded' && (
                          <span className="text-xs font-bold text-amber-600 inline-flex items-center gap-1">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>⚠️ Self-Funded / Capital Burn</span>
                          </span>
                        )}
                        {m.status === 'burn_alert' && (
                          <span className="text-xs font-bold text-red-600 inline-flex items-center gap-1">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>⚠️ Overspent Deficit Alert</span>
                          </span>
                        )}
                        {m.status === 'no_financials' && (
                          <span className="text-xs text-slate-400 font-medium">No Transactions Logged</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Cost Burn Breakdown for This Site */}
                  <div className="bg-slate-50/80 rounded-xl p-4 border border-slate-100 space-y-3">
                    <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                      COST BURN BREAKDOWN FOR THIS SITE:
                    </span>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      {/* Material Purchases & Imports */}
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs text-slate-500 block">Material Purchases &amp; Inwards</span>
                        </div>
                        <span className="text-base font-extrabold text-slate-800 block">
                          ₹{m.materialSpent.toLocaleString('en-IN')}
                        </span>
                        <span className="text-[10px] text-slate-400 block">
                          {m.materialInwardsCount > 0 ? `${m.materialInwardsCount} Delivery Challans Logged` : 'No material bills logged'}
                        </span>
                      </div>

                      {/* Labour Wages */}
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs text-slate-500 block">Labour &amp; Mistry Wages</span>
                          <span className="text-[9px] font-bold px-1 rounded bg-blue-100/70 text-blue-700">Rates</span>
                        </div>
                        <span className="text-base font-extrabold text-slate-800 block">
                          ₹{m.labourSpent.toLocaleString('en-IN')}
                        </span>
                        <span className="text-[10px] text-slate-400 block">
                          {m.shiftCount} shifts • {m.uniqueWorkerCount} workers
                        </span>
                      </div>

                      {/* Thikedars */}
                      <div className="space-y-0.5">
                        <span className="text-xs text-slate-500 block">Thikedars (Ceiling/Polish)</span>
                        <span className="text-base font-extrabold text-slate-800 block">
                          ₹{m.thikedarSpent.toLocaleString('en-IN')}
                        </span>
                        <span className="text-[10px] text-slate-400 block">Equipment &amp; Contractors</span>
                      </div>

                      {/* Site Petty */}
                      <div className="space-y-0.5">
                        <span className="text-xs text-slate-500 block">Site Petty &amp; Debris</span>
                        <span className="text-base font-extrabold text-slate-800 block">
                          ₹{m.pettySpent.toLocaleString('en-IN')}
                        </span>
                        <span className="text-[10px] text-slate-400 block">Disposal &amp; Local Kharcha</span>
                      </div>
                    </div>

                    {/* Recent Inwards Preview for this site */}
                    {m.recentInwards.length > 0 && (
                      <div className="pt-2 border-t border-slate-200/60 mt-2">
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-[11px] font-bold text-slate-600 flex items-center gap-1">
                            <Truck className="w-3 h-3 text-amber-600" />
                            <span>Recent Material Shipments for {m.site.name}:</span>
                          </span>
                          <button
                            onClick={() => {
                              setFilterMaterialSiteId(m.site.id);
                              setActiveSubTab('material_imports');
                            }}
                            className="text-[11px] font-bold text-blue-600 hover:text-blue-800"
                          >
                            View All ({m.materialInwardsCount}) →
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          {m.recentInwards.map((inw) => (
                            <div key={inw.id} className="bg-white rounded-lg p-2 border border-slate-200/80 text-xs">
                              <div className="flex items-center justify-between font-bold text-slate-800 truncate">
                                <span>{inw.materialName}</span>
                                <span className="text-emerald-600">₹{inw.amount.toLocaleString('en-IN')}</span>
                              </div>
                              <div className="text-[10px] text-slate-500 flex items-center justify-between mt-0.5">
                                <span>{inw.quantity} • {inw.vendorName}</span>
                                <span>{inw.date}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      onClick={() => handleOpenMaterialModal(m.site)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold transition-all shadow-sm active:scale-95"
                    >
                      <Package className="w-3.5 h-3.5 text-amber-600" />
                      <span>+ Inward Material</span>
                    </button>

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
        </div>
      )}

      {/* ========================================================================= */}
      {/* VIEW B: MATERIAL IMPORTS & INWARD REGISTER TAB */}
      {/* ========================================================================= */}
      {activeSubTab === 'material_imports' && (
        <div className="space-y-6">
          {/* Material Inward Summary KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-sm space-y-1">
              <span className="text-[11px] font-bold text-amber-600 uppercase tracking-wider block">
                TOTAL MATERIAL VALUE
              </span>
              <p className="text-2xl font-black text-slate-900">
                ₹{materialTotals.overallTotal.toLocaleString('en-IN')}
              </p>
              <span className="text-xs text-slate-400 font-medium">All inward challans across sites</span>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-sm space-y-1">
              <span className="text-[11px] font-bold text-emerald-600 uppercase tracking-wider block">
                TODAY&apos;S MATERIAL INWARD
              </span>
              <p className="text-2xl font-black text-emerald-600">
                ₹{materialTotals.todayTotal.toLocaleString('en-IN')}
              </p>
              <span className="text-xs text-slate-400 font-medium">Arrived today ({getTodayDateString()})</span>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-sm space-y-1">
              <span className="text-[11px] font-bold text-blue-600 uppercase tracking-wider block">
                TOTAL DELIVERIES / CHALLANS
              </span>
              <p className="text-2xl font-black text-blue-600">
                {materialTotals.totalCount} Shipments
              </p>
              <span className="text-xs text-slate-400 font-medium">Verified at site gates</span>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-sm space-y-1">
              <span className="text-[11px] font-bold text-indigo-600 uppercase tracking-wider block">
                SITES SUPPLIED
              </span>
              <p className="text-2xl font-black text-indigo-600">
                {materialTotals.sitesSupplied} Projects
              </p>
              <span className="text-xs text-slate-400 font-medium">Receiving materials</span>
            </div>
          </div>

          {/* Section Header & Filters */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
                  <Package className="w-5 h-5 text-amber-600" />
                  <span>Site Material Imports &amp; Inward Register</span>
                </h2>
                <p className="text-xs text-slate-500 mt-1 font-medium">
                  Add daily material shipments (cement, steel, sand, tiles) per site with challan numbers, quantity, and cost.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => handleOpenMaterialModal()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold shadow-md transition-all active:scale-95"
                >
                  <Plus className="w-4 h-4" />
                  <span>+ Inward Material to Site</span>
                </button>

                <button
                  onClick={loadData}
                  disabled={loading}
                  className="p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 transition-all"
                  title="Refresh Material Inwards"
                >
                  <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {/* Filter Bar */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-100">
              {/* Site Selector Filter */}
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Filter by Site
                </label>
                <select
                  value={filterMaterialSiteId}
                  onChange={(e) => setFilterMaterialSiteId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 bg-white focus:outline-none focus:border-amber-500"
                >
                  <option value="all">📍 All Construction Sites ({materialInwards.length})</option>
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Date Filter */}
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Filter by Date
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="date"
                    value={filterMaterialDate}
                    onChange={(e) => setFilterMaterialDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-800 bg-white focus:outline-none focus:border-amber-500"
                  />
                  {filterMaterialDate && (
                    <button
                      onClick={() => setFilterMaterialDate('')}
                      className="px-2 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs text-slate-600 font-bold"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              {/* Search Bar */}
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Search Inward Register
                </label>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    placeholder="Search material, vendor, challan..."
                    value={materialSearchQuery}
                    onChange={(e) => setMaterialSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-800 focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Material Inwards Table */}
          {loading ? (
            <div className="py-16 text-center text-xs text-slate-500 animate-pulse bg-white rounded-2xl border border-slate-200">
              Loading material delivery challans...
            </div>
          ) : filteredMaterialInwards.length === 0 ? (
            <div className="py-16 text-center bg-white rounded-2xl border border-slate-200 p-8 space-y-3">
              <Package className="w-12 h-12 text-slate-300 mx-auto" />
              <h3 className="text-sm font-bold text-slate-700">No Material Inwards Recorded</h3>
              <p className="text-xs text-slate-500">
                {filterMaterialSiteId !== 'all' || filterMaterialDate || materialSearchQuery
                  ? 'No inward entries match your active filters. Try clearing filters.'
                  : 'Click "+ Inward Material to Site" to log your first incoming shipment.'}
              </p>
              <button
                onClick={() => handleOpenMaterialModal()}
                className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Inward Material</span>
              </button>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-50/80 text-slate-500 uppercase text-[10px] font-extrabold border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4">Date &amp; Site</th>
                      <th className="py-3 px-4">Material Details</th>
                      <th className="py-3 px-4">Quantity</th>
                      <th className="py-3 px-4">Supplier / Vendor</th>
                      <th className="py-3 px-4">Challan / Vehicle</th>
                      <th className="py-3 px-4">Total Amount</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {filteredMaterialInwards.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                        {/* Date & Site */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className="font-bold text-slate-900 block">{item.date}</span>
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full mt-0.5">
                            📍 {item.siteName}
                          </span>
                        </td>

                        {/* Material Details */}
                        <td className="py-3.5 px-4">
                          <span className="font-extrabold text-slate-900 block">{item.materialName}</span>
                          <span className="text-[10px] text-slate-400 block">{item.category || 'General'}</span>
                        </td>

                        {/* Quantity */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className="font-mono font-bold text-slate-800 bg-slate-100 px-2 py-1 rounded-lg">
                            {item.quantity}
                          </span>
                        </td>

                        {/* Supplier / Vendor */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className="font-bold text-slate-800 block">{item.vendorName}</span>
                          {item.receivedBy && (
                            <span className="text-[10px] text-slate-400 block">Recv: {item.receivedBy}</span>
                          )}
                        </td>

                        {/* Challan & Vehicle */}
                        <td className="py-3.5 px-4 whitespace-nowrap font-mono text-[11px] text-slate-600">
                          {item.challanNumber ? (
                            <span className="block font-semibold">Challan: {item.challanNumber}</span>
                          ) : (
                            <span className="text-slate-400 italic block">No challan no</span>
                          )}
                          {item.vehicleNumber && (
                            <span className="text-[10px] text-slate-500 block">Veh: {item.vehicleNumber}</span>
                          )}
                        </td>

                        {/* Amount */}
                        <td className="py-3.5 px-4 whitespace-nowrap font-mono">
                          <span className="text-sm font-black text-slate-900">
                            ₹{item.amount.toLocaleString('en-IN')}
                          </span>
                        </td>

                        {/* Payment Status */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {item.paymentStatus === 'paid' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Paid</span>
                            </span>
                          ) : item.paymentStatus === 'credit' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-50 text-amber-700 border border-amber-200">
                              <AlertTriangle className="w-3 h-3" />
                              <span>Credit / Due</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-50 text-blue-700 border border-blue-200">
                              <span>Partial</span>
                            </span>
                          )}
                        </td>

                        {/* Actions */}
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <button
                            onClick={() => handleDeleteMaterialInward(item.id, item.materialName)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                            title="Delete Material Record"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* VIEW C: CASH FLOW FORECAST TAB */}
      {/* ========================================================================= */}
      {activeSubTab === 'forecast' && (
        <div className="space-y-6">
          {/* Top Forecast KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-sm space-y-1">
              <span className="text-[11px] font-bold text-red-500 uppercase tracking-wider block">
                PROJECTED OUTFLOW ({forecastHorizon === '7_days' ? '7 DAYS' : forecastHorizon === '15_days' ? '15 DAYS' : '30 DAYS'})
              </span>
              <p className="text-2xl font-black text-slate-900">
                ₹{forecastData.totalProjectedOutflow.toLocaleString('en-IN')}
              </p>
              <span className="text-xs text-slate-400 font-medium">Estimated labour &amp; material burn</span>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-sm space-y-1">
              <span className="text-[11px] font-bold text-blue-600 uppercase tracking-wider block">
                DAILY CASH BURN RUN-RATE
              </span>
              <p className="text-2xl font-black text-blue-600">
                ₹{forecastData.totalDailyBurn.toLocaleString('en-IN')}<span className="text-xs font-normal text-slate-500"> /day</span>
              </p>
              <span className="text-xs text-slate-400 font-medium">Active site wages &amp; daily supply</span>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-sm space-y-1">
              <span className="text-[11px] font-bold text-emerald-600 uppercase tracking-wider block">
                PENDING CLIENT RECEIVABLES
              </span>
              <p className="text-2xl font-black text-emerald-600">
                {forecastData.totalPendingReceivables > 0 ? `₹${formatLakhsCr(forecastData.totalPendingReceivables)}` : '₹0'}
              </p>
              <span className="text-xs text-slate-400 font-medium">Unbilled contract milestones</span>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-sm space-y-1">
              <span className="text-[11px] font-bold text-amber-600 uppercase tracking-wider block">
                CASH RUNWAY
              </span>
              <p className="text-2xl font-black text-amber-600">
                {forecastData.runwayDays > 0 ? `${forecastData.runwayDays} Days` : overallTotals.netFreeCash > 0 ? 'Surplus Cash' : 'Capital Needed'}
              </p>
              <span className="text-xs text-slate-400 font-medium">
                {forecastData.runwayDays > 0 ? 'Before next milestone funding' : 'Immediate client inflow required'}
              </span>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-sm space-y-1 col-span-2 md:col-span-1">
              <span className="text-[11px] font-bold text-indigo-600 uppercase tracking-wider block">
                FORECAST HORIZON
              </span>
              <p className="text-2xl font-black text-indigo-600">
                {forecastData.horizonDays} Days
              </p>
              <span className="text-xs text-slate-400 font-medium">Working capital planning window</span>
            </div>
          </div>

          {/* Forecast Horizon Selector & Advisory Banner */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
                  <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
                  <span>Site Cash Flow &amp; Working Capital Forecast</span>
                </h2>
                <p className="text-xs text-slate-500 mt-1 font-medium">
                  Predict upcoming cash requirements, weekly wage liabilities, and client milestone timings.
                </p>
              </div>

              {/* Horizon Toggle */}
              <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl">
                <button
                  onClick={() => setForecastHorizon('7_days')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    forecastHorizon === '7_days'
                      ? 'bg-white text-blue-600 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  7 Days
                </button>
                <button
                  onClick={() => setForecastHorizon('15_days')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    forecastHorizon === '15_days'
                      ? 'bg-white text-blue-600 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  15 Days
                </button>
                <button
                  onClick={() => setForecastHorizon('30_days')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    forecastHorizon === '30_days'
                      ? 'bg-white text-blue-600 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  30 Days
                </button>
              </div>
            </div>

            {/* Outflow Breakdown Cards (Labour vs Material) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
              <div className="bg-blue-50/60 rounded-xl p-4 border border-blue-100">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-blue-800 uppercase tracking-wider flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-blue-600" />
                    <span>Projected Labour Wage Obligation</span>
                  </span>
                  <span className="text-xs font-extrabold text-blue-700 bg-blue-100/80 px-2 py-0.5 rounded-md">
                    {forecastData.horizonDays} Days
                  </span>
                </div>
                <div className="text-2xl font-black text-slate-900 mt-2">
                  ₹{forecastData.totalProjectedLabour.toLocaleString('en-IN')}
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  Estimated worker wages across active construction sites based on real daily rates.
                </p>
              </div>

              <div className="bg-amber-50/60 rounded-xl p-4 border border-amber-100">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-amber-800 uppercase tracking-wider flex items-center gap-1.5">
                    <Package className="w-4 h-4 text-amber-600" />
                    <span>Projected Material &amp; Supplier Inwards</span>
                  </span>
                  <span className="text-xs font-extrabold text-amber-700 bg-amber-100/80 px-2 py-0.5 rounded-md">
                    {forecastData.horizonDays} Days
                  </span>
                </div>
                <div className="text-2xl font-black text-slate-900 mt-2">
                  ₹{forecastData.totalProjectedMaterial.toLocaleString('en-IN')}
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  Estimated material deliveries based on current site consumption run-rates.
                </p>
              </div>
            </div>
          </div>

          {/* Site-by-Site Forecast Projections Table */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Site-Wise {forecastData.horizonDays}-Day Cash Flow &amp; Margin Projections
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Detailed projection for each active site based on workforce size and burn rate.
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50/80 text-slate-500 uppercase text-[10px] font-extrabold border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Site Name</th>
                    <th className="py-3 px-4">Est. Daily Burn</th>
                    <th className="py-3 px-4">Projected {forecastData.horizonDays}-Day Outflow</th>
                    <th className="py-3 px-4">Pending Receivables</th>
                    <th className="py-3 px-4">Contract Booking</th>
                    <th className="py-3 px-4">Est. Final Margin</th>
                    <th className="py-3 px-4 text-right">Forecast Health</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {forecastData.siteForecasts.map((siteF) => (
                    <tr key={siteF.site.id} className="hover:bg-slate-50/80 transition-colors">
                      {/* Site Name & Code */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="font-extrabold text-slate-900 block">{siteF.site.name}</span>
                        <span className="text-[10px] text-slate-400 block font-mono">
                          {siteF.code} • {siteF.shiftCount} shifts recorded
                        </span>
                      </td>

                      {/* Daily Burn Rate */}
                      <td className="py-3.5 px-4 whitespace-nowrap font-mono">
                        <span className="font-bold text-slate-800">
                          {siteF.dailyBurn > 0 ? `₹${siteF.dailyBurn.toLocaleString('en-IN')}/day` : '₹0/day'}
                        </span>
                        <span className="text-[10px] text-slate-400 block">
                          Labour: ₹{siteF.avgDailyLabour.toLocaleString('en-IN')}
                        </span>
                      </td>

                      {/* Projected Outflow for Horizon */}
                      <td className="py-3.5 px-4 whitespace-nowrap font-mono">
                        <span className="font-extrabold text-red-600 block">
                          ₹{siteF.projectedTotalOutflow.toLocaleString('en-IN')}
                        </span>
                        <span className="text-[10px] text-slate-400 block">
                          Wages: ₹{siteF.projectedLabour.toLocaleString('en-IN')}
                        </span>
                      </td>

                      {/* Pending Receivables */}
                      <td className="py-3.5 px-4 whitespace-nowrap font-mono">
                        <span className="font-bold text-emerald-600 block">
                          {siteF.pendingContractReceivable > 0 ? `₹${siteF.pendingContractReceivable.toLocaleString('en-IN')}` : '₹0'}
                        </span>
                        <span className="text-[10px] text-slate-400 block">
                          Collected: ₹{siteF.clientCashReceived.toLocaleString('en-IN')}
                        </span>
                      </td>

                      {/* Contract Booking */}
                      <td className="py-3.5 px-4 whitespace-nowrap font-mono">
                        <span className="font-bold text-slate-900 block">
                          {siteF.contractBooking > 0 ? `₹${siteF.contractBooking.toLocaleString('en-IN')}` : 'Unset'}
                        </span>
                        <span className="text-[10px] text-slate-400 block">
                          Target: {siteF.targetBudget > 0 ? `₹${formatLakhsCr(siteF.targetBudget)}` : 'Unset'}
                        </span>
                      </td>

                      {/* Estimated Final Margin */}
                      <td className="py-3.5 px-4 whitespace-nowrap font-mono">
                        {siteF.contractBooking > 0 ? (
                          <>
                            <span className={`font-black block ${siteF.estimatedFinalMargin >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                              {siteF.estimatedFinalMargin >= 0 ? `+₹${siteF.estimatedFinalMargin.toLocaleString('en-IN')}` : `-₹${Math.abs(siteF.estimatedFinalMargin).toLocaleString('en-IN')}`}
                            </span>
                            <span className="text-[10px] text-slate-500 block">
                              Margin: {siteF.marginPercent}%
                            </span>
                          </>
                        ) : (
                          <span className="text-slate-400 italic">No Contract Set</span>
                        )}
                      </td>

                      {/* Forecast Health */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        {siteF.contractBooking > 0 && siteF.marginPercent >= 15 ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            <span>Profitable (~{siteF.marginPercent}%)</span>
                          </span>
                        ) : siteF.contractBooking > 0 && siteF.marginPercent >= 0 ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-amber-50 text-amber-700 border border-amber-200">
                            <AlertTriangle className="w-3 h-3 text-amber-600" />
                            <span>Tight Margin ({siteF.marginPercent}%)</span>
                          </span>
                        ) : siteF.contractBooking > 0 ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-red-50 text-red-700 border border-red-200">
                            <AlertTriangle className="w-3 h-3 text-red-600" />
                            <span>Deficit Alert</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600">
                            <span>Contract Unset</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: INWARD MATERIAL TO SITE */}
      {/* ========================================================================= */}
      {showMaterialModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 space-y-5 animate-in fade-in zoom-in-95 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <span className="text-[10px] font-bold text-amber-600 uppercase tracking-wider">
                  Site Inventory &amp; Supplies
                </span>
                <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <Package className="w-5 h-5 text-amber-500" />
                  <span>Inward Material to Site</span>
                </h3>
              </div>
              <button
                onClick={() => setShowMaterialModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleMaterialInwardSubmit} className="space-y-4">
              {/* Site & Date */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Select Construction Site *
                  </label>
                  <select
                    required
                    value={inwardSiteId}
                    onChange={(e) => setInwardSiteId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-900 bg-white focus:outline-none focus:border-amber-500"
                  >
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Arrival Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={inwardDate}
                    onChange={(e) => setInwardDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              {/* Material Name & Category */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Material Item Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Ultratech Cement 53G"
                    value={inwardMaterialName}
                    onChange={(e) => setInwardMaterialName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-900 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Category
                  </label>
                  <select
                    value={inwardCategory}
                    onChange={(e) => setInwardCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 bg-white focus:outline-none focus:border-amber-500"
                  >
                    <option value="Cement & Aggregates">Cement &amp; Aggregates</option>
                    <option value="Steel & Iron">Steel &amp; Iron (TMT)</option>
                    <option value="Bricks & Blocks">Bricks &amp; Blocks</option>
                    <option value="Sand & Rori">Sand, Rori &amp; Badarpur</option>
                    <option value="Tiles & Flooring">Tiles &amp; Flooring</option>
                    <option value="Wood & Plywood">Wood, Plywood &amp; Doors</option>
                    <option value="Plumbing & Pipes">Plumbing &amp; Pipes</option>
                    <option value="Electrical & Wire">Electrical &amp; Wires</option>
                    <option value="Paint & Chemicals">Paint &amp; Chemicals</option>
                    <option value="General Hardware">General Hardware</option>
                  </select>
                </div>
              </div>

              {/* Quantity & Amount */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Quantity Received *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 50 Bags / 2.5 MT"
                    value={inwardQuantity}
                    onChange={(e) => setInwardQuantity(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Total Amount (₹) *
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-2 text-slate-400 font-bold text-sm">₹</span>
                    <input
                      type="number"
                      step="any"
                      required
                      min="1"
                      placeholder="e.g. 19000"
                      value={inwardAmount}
                      onChange={(e) => setInwardAmount(e.target.value)}
                      className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-900 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>
              </div>

              {/* Supplier / Vendor Name & Payment Status */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Supplier / Vendor Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Aggarwal Building Material"
                    value={inwardVendorName}
                    onChange={(e) => setInwardVendorName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Payment Status
                  </label>
                  <select
                    value={inwardPaymentStatus}
                    onChange={(e) => setInwardPaymentStatus(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 bg-white focus:outline-none focus:border-amber-500"
                  >
                    <option value="paid">Paid (Cash/Online)</option>
                    <option value="credit">Credit / Due (Udhaar)</option>
                    <option value="partial">Partially Paid</option>
                  </select>
                </div>
              </div>

              {/* Challan No & Vehicle No */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Delivery Challan / Bill No (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. CH-8902"
                    value={inwardChallanNo}
                    onChange={(e) => setInwardChallanNo(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:border-amber-500 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Vehicle Reg No (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. DL 1L AA 4521"
                    value={inwardVehicleNo}
                    onChange={(e) => setInwardVehicleNo(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:border-amber-500 uppercase font-mono"
                  />
                </div>
              </div>

              {/* Received By Supervisor & Notes */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Received By (Site Supervisor)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Ramesh Supervisor"
                    value={inwardReceivedBy}
                    onChange={(e) => setInwardReceivedBy(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Notes / Remarks
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Unloaded at Block B"
                    value={inwardNotes}
                    onChange={(e) => setInwardNotes(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowMaterialModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingMaterial}
                  className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold shadow-md transition-all disabled:opacity-50"
                >
                  {submittingMaterial ? 'Saving...' : 'Save Material Inward'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* OTHER MODALS: MILESTONE, EXPENSE & EDIT BUDGET */}
      {/* ========================================================================= */}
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
                  placeholder="e.g. 1st Running Bill / Milestone 1"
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
                    className={`py-2 px-3 rounded-xl border text-xs font-bold text-left transition-all ${expenseCategory === 'material'
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                  >
                    📦 Material Purchases
                  </button>
                  <button
                    type="button"
                    onClick={() => setExpenseCategory('wage')}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold text-left transition-all ${expenseCategory === 'wage'
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                  >
                    👷 Labour / Wages
                  </button>
                  <button
                    type="button"
                    onClick={() => setExpenseCategory('contractor')}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold text-left transition-all ${expenseCategory === 'contractor'
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                  >
                    🔨 Thikedars / Polish
                  </button>
                  <button
                    type="button"
                    onClick={() => setExpenseCategory('petty')}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold text-left transition-all ${expenseCategory === 'petty'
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

      {editBudgetSite && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 space-y-5 animate-in fade-in zoom-in-95 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <span className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">
                  Site Financial Setup
                </span>
                <h3 className="text-base font-extrabold text-slate-900">
                  Configure Budget &amp; Contract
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
                    Project Code (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. DENTAL-W"
                    value={editCode}
                    onChange={(e) => setEditCode(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-900 focus:outline-none focus:border-blue-600 uppercase"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Trade Category (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Interior Turnkey / Civil"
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
                    placeholder="e.g. Dental World Clinic"
                    value={editClientName}
                    onChange={(e) => setEditClientName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:border-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Project Scope / Area
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 2,400 sq ft"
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
                    placeholder="Enter total agreed contract value"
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
                      placeholder="Max planned expense budget"
                      value={editTargetBudget}
                      onChange={(e) => setEditTargetBudget(e.target.value)}
                      className="w-full pl-8 pr-4 py-2 rounded-xl border border-slate-200 text-slate-900 text-xs font-bold focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Client Cash Received to Date (₹)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-2.5 text-slate-400 font-bold text-sm">₹</span>
                    <input
                      type="number"
                      step="any"
                      placeholder="Total received so far"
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
                  {submittingEditBudget ? 'Saving...' : 'Save Site Budget'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
