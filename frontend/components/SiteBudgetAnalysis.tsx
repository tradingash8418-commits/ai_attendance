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
  Download,
  Printer,
} from 'lucide-react';
import { SitesService } from '@/services/sites.service';
import { PaymentLedgerService, isClientMilestoneReceipt } from '@/services/payment-ledger.service';
import { AttendanceService } from '@/services/attendance.service';
import { WorkersService } from '@/services/workers.service';
import { SiteMaterialsService } from '@/services/site-materials.service';
import { generateSiteTransactionsPdf } from '@/lib/site-transactions-pdf';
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
  gstRate: number;
  gstAmount: number;
  contractWithGst: number;
  profitMarginType: 'percent' | 'amount';
  profitMarginValue: number;
  targetProfitAmount: number;
  targetProfitPercent: number;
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
  const [editGstRate, setEditGstRate] = useState<string>('18');
  const [editProfitMarginType, setEditProfitMarginType] = useState<'percent' | 'amount'>('percent');
  const [editProfitMarginValue, setEditProfitMarginValue] = useState<string>('');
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
      const gstRate = typeof site.gstRate === 'number' && site.gstRate >= 0 ? site.gstRate : 18;
      const gstAmount = contractBooking > 0 ? Math.round(contractBooking * (gstRate / 100)) : 0;
      const contractWithGst = contractBooking + gstAmount;
      const profitMarginType: 'percent' | 'amount' = site.profitMarginType === 'amount' ? 'amount' : 'percent';
      const profitMarginValue = typeof site.profitMarginValue === 'number' && site.profitMarginValue >= 0
        ? site.profitMarginValue
        : 0;
      // Profit margin is always calculated strictly on Base Contract Amount (excluding GST)
      const targetProfitAmount =
        profitMarginType === 'percent'
          ? (contractBooking > 0 && profitMarginValue > 0 ? Math.round(contractBooking * (profitMarginValue / 100)) : 0)
          : Math.round(profitMarginValue);
      const targetProfitPercent =
        profitMarginType === 'percent'
          ? profitMarginValue
          : (contractBooking > 0 && targetProfitAmount > 0 ? Math.round((targetProfitAmount / contractBooking) * 1000) / 10 : 0);
      const targetBudget = typeof site.targetBudget === 'number' && site.targetBudget > 0
        ? site.targetBudget
        : 0;
      const clientCashReceived = typeof site.clientCashReceived === 'number' && site.clientCashReceived > 0
        ? site.clientCashReceived
        : 0;

      // 2. Filter expense payments recorded for this site (strictly exclude client milestone inflows)
      const sitePayments = payments.filter((p) => {
        if (isClientMilestoneReceipt(p)) return false;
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

      // 6. Site Petty & Debris (Kharcha / Travelling / Miscellaneous)
      const pettySpent = sitePayments
        .filter((p) => p.category === 'kharcha' || p.category === 'travelling' || p.category === 'deduction')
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
        gstRate,
        gstAmount,
        contractWithGst,
        profitMarginType,
        profitMarginValue,
        targetProfitAmount,
        targetProfitPercent,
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
    const todayStr = getTodayDateString();
    const [ty, tm, td] = todayStr.split('-').map((n) => parseInt(n, 10));
    const startObj = new Date(ty || new Date().getFullYear(), (tm || 1) - 1, td || 1);
    startObj.setDate(startObj.getDate() - (horizonDays - 1));
    const windowStartStr = `${startObj.getFullYear()}-${String(startObj.getMonth() + 1).padStart(2, '0')}-${String(startObj.getDate()).padStart(2, '0')}`;
    const isInWindow = (d?: string) => Boolean(d && d >= windowStartStr && d <= todayStr);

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
      const siteInwards = materialInwards.filter(
        (inw) =>
          (inw.siteId && inw.siteId === m.site.id) ||
          (inw.siteName && inw.siteName.trim().toLowerCase() === m.site.name.trim().toLowerCase())
      );
      const distinctMaterialDates = new Set(siteInwards.map((inw) => inw.date)).size;
      const avgDailyMaterial = distinctMaterialDates > 0
        ? Math.round(m.materialInwardTotal / distinctMaterialDates)
        : 0;

      // 3. Actual historical outflow over the selected Last N Days window (exclude client inflows)
      const windowPayments = payments.filter((p) => {
        if (isClientMilestoneReceipt(p)) return false;
        const matchesSite =
          (p.siteId && p.siteId === m.site.id) ||
          (p.siteName && p.siteName.trim().toLowerCase() === m.site.name.trim().toLowerCase());
        return matchesSite && isInWindow(p.paymentDate);
      });

      const windowInwardsTotal = siteInwards
        .filter((inw) => isInWindow(inw.date))
        .reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
      const windowLedgerMaterial = windowPayments
        .filter((p) => p.category === 'material' || p.category === 'vendor')
        .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
      const lastHorizonMaterial = Math.max(windowInwardsTotal, windowLedgerMaterial);

      const windowAttendanceWages = siteAttendance
        .filter((a) => isInWindow(a.date))
        .reduce((sum, a) => {
          const rate = workerRateMap.get(a.workerId) || 0;
          const hajri = typeof a.hajri === 'number' ? a.hajri : 0;
          return sum + Math.round(hajri * rate);
        }, 0);
      const windowPaymentWages = windowPayments
        .filter((p) => p.category === 'wage' || p.category === 'advance')
        .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
      const lastHorizonLabour = Math.max(windowAttendanceWages, windowPaymentWages);

      const lastHorizonOther = windowPayments
        .filter(
          (p) =>
            p.category === 'equipment' ||
            p.category === 'other' ||
            p.category === 'kharcha' ||
            p.category === 'travelling' ||
            p.category === 'deduction'
        )
        .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

      const lastHorizonOutflow = lastHorizonMaterial + lastHorizonLabour + lastHorizonOther;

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
        lastHorizonLabour,
        lastHorizonMaterial,
        lastHorizonOther,
        lastHorizonOutflow,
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
    const totalLastHorizonOutflow = siteForecasts.reduce((sum, s) => sum + s.lastHorizonOutflow, 0);
    const totalProjectedLabour = siteForecasts.reduce((sum, s) => sum + s.projectedLabour, 0);
    const totalProjectedMaterial = siteForecasts.reduce((sum, s) => sum + s.projectedMaterial, 0);
    const totalProjectedOutflow = siteForecasts.reduce((sum, s) => sum + s.projectedTotalOutflow, 0);
    const totalPendingReceivables = siteForecasts.reduce((sum, s) => sum + s.pendingContractReceivable, 0);

    const runwayDays = totalDailyBurn > 0 && overallTotals.netFreeCash > 0
      ? Math.round(overallTotals.netFreeCash / totalDailyBurn)
      : 0;

    return {
      horizonDays,
      windowStartStr,
      todayStr,
      siteForecasts,
      totalDailyBurn,
      totalLastHorizonOutflow,
      totalProjectedLabour,
      totalProjectedMaterial,
      totalProjectedOutflow,
      totalPendingReceivables,
      runwayDays,
    };
  }, [siteMetrics, payments, attendanceRecords, workerRateMap, materialInwards, forecastHorizon, overallTotals.netFreeCash]);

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
        category: 'client_receipt',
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
    setEditGstRate(
      typeof m.site.gstRate === 'number' && m.site.gstRate >= 0 ? String(m.site.gstRate) : '18'
    );
    setEditProfitMarginType(m.site.profitMarginType === 'amount' ? 'amount' : 'percent');
    setEditProfitMarginValue(
      typeof m.site.profitMarginValue === 'number' && m.site.profitMarginValue > 0
        ? String(m.site.profitMarginValue)
        : ''
    );
    setEditTargetBudget(m.site.targetBudget ? String(m.site.targetBudget) : '');
    setEditCashReceived(m.site.clientCashReceived ? String(m.site.clientCashReceived) : '');
  };

  const handleEditBudgetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editBudgetSite) return;

    const baseAmount = parseFloat(editBookingAmount) || 0;
    const parsedGstRate = editGstRate.trim() === '' ? 18 : Math.max(0, parseFloat(editGstRate) || 0);
    const calculatedGstAmount = baseAmount > 0 ? Math.round(baseAmount * (parsedGstRate / 100)) : 0;
    const rawProfitValue = Math.max(0, parseFloat(editProfitMarginValue) || 0);
    // Calculate target profit strictly on Base Contract Amount (Excl. GST)
    const calculatedProfitAmount =
      editProfitMarginType === 'percent'
        ? (baseAmount > 0 && rawProfitValue > 0 ? Math.round(baseAmount * (rawProfitValue / 100)) : 0)
        : Math.round(rawProfitValue);

    setSubmittingEditBudget(true);
    try {
      await SitesService.updateSite(editBudgetSite.id, {
        code: editCode.trim(),
        clientName: editClientName.trim(),
        projectSize: editProjectSize.trim(),
        tradeCategory: editTradeCategory.trim(),
        contractBookingAmount: baseAmount,
        gstRate: parsedGstRate,
        gstAmount: calculatedGstAmount,
        profitMarginType: editProfitMarginType,
        profitMarginValue: rawProfitValue,
        profitMarginAmount: calculatedProfitAmount,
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
    <div className="space-y-5">
      {/* 1. Top Navigation Sub-Tab Bar */}
      <div className="border-b border-[#e3e8ee]">
        <div className="flex items-center space-x-6 overflow-x-auto" aria-label="Khata Tabs">
          <button
            onClick={() => setActiveSubTab('budget')}
            className={`pb-2.5 px-0.5 text-[13px] font-medium border-b-2 flex items-center gap-1.5 transition-colors shrink-0 ${activeSubTab === 'budget'
              ? 'border-[#635bff] text-[#635bff] font-semibold'
              : 'border-transparent text-[#697386] hover:text-[#1a1f36]'
              }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Site Budget &amp; P&amp;L</span>
          </button>

          <button
            onClick={() => setActiveSubTab('material_imports')}
            className={`pb-2.5 px-0.5 text-[13px] font-medium border-b-2 flex items-center gap-1.5 transition-colors shrink-0 ${activeSubTab === 'material_imports'
              ? 'border-[#635bff] text-[#635bff] font-semibold'
              : 'border-transparent text-[#697386] hover:text-[#1a1f36]'
              }`}
          >
            <Package className="w-3.5 h-3.5" />
            <span>Material Imports ({materialInwards.length})</span>
          </button>

          <button
            onClick={() => setActiveSubTab('forecast')}
            className={`pb-2.5 px-0.5 text-[13px] font-medium border-b-2 flex items-center gap-1.5 transition-colors shrink-0 ${activeSubTab === 'forecast'
              ? 'border-[#635bff] text-[#635bff] font-semibold'
              : 'border-transparent text-[#697386] hover:text-[#1a1f36]'
              }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Cash Flow Forecast</span>
          </button>
        </div>
      </div>

      {/* VIEW A: SITE BUDGET & CASH P&L TAB */}
      {activeSubTab === 'budget' && (
        <div className="space-y-5">
          {/* Top Summary KPI Strip */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 bg-white rounded-lg border border-[#e3e8ee] divide-y lg:divide-y-0 lg:divide-x divide-[#e3e8ee]">
            <div className="p-4">
              <span className="text-[12px] font-medium text-[#697386] block">Collected</span>
              <p className="text-[18px] font-semibold text-[#00875a] mt-1 tabular-nums">
                {overallTotals.collected > 0 ? `₹${formatLakhsCr(overallTotals.collected)}` : '₹0'}
              </p>
              <span className="text-[11px] text-[#8792a2] mt-0.5 block">From Clients</span>
            </div>

            <div className="p-4">
              <span className="text-[12px] font-medium text-[#697386] block">Total site outflow</span>
              <p className="text-[18px] font-semibold text-[#c53030] mt-1 tabular-nums">
                {overallTotals.spent > 0 ? `₹${formatLakhsCr(overallTotals.spent)}` : '₹0'}
              </p>
              <span className="text-[11px] text-[#8792a2] mt-0.5 block">Materials, Labour &amp; Debris</span>
            </div>

            <div className="p-4">
              <span className="text-[12px] font-medium text-[#697386] block">Free operating cash</span>
              <p className={`text-[18px] font-semibold mt-1 tabular-nums ${overallTotals.netFreeCash >= 0 ? 'text-[#635bff]' : 'text-[#b7791f]'}`}>
                {overallTotals.netFreeCash !== 0 ? `₹${formatLakhsCr(Math.abs(overallTotals.netFreeCash))}` : '₹0'}
              </p>
              <span className="text-[11px] text-[#8792a2] mt-0.5 block">
                {overallTotals.collected === 0 && overallTotals.spent === 0
                  ? 'No Cash Inflow Yet'
                  : overallTotals.netFreeCash >= 0
                    ? 'Client Funded Surplus'
                    : 'Self-Funded Burn'}
              </span>
            </div>

            <div className="p-4">
              <span className="text-[12px] font-medium text-[#697386] block">Material inwards</span>
              <p className="text-[18px] font-semibold text-[#1a1f36] mt-1 tabular-nums">
                {overallTotals.materialTotal > 0 ? `₹${formatLakhsCr(overallTotals.materialTotal)}` : '₹0'}
              </p>
              <span className="text-[11px] text-[#8792a2] mt-0.5 block">{materialInwards.length} Shipments Logged</span>
            </div>

            <div className="p-4">
              <span className="text-[12px] font-medium text-[#697386] block">Labour liability</span>
              <p className="text-[18px] font-semibold text-[#1a1f36] mt-1 tabular-nums">
                {overallTotals.labourTotal > 0 ? `₹${formatLakhsCr(overallTotals.labourTotal)}` : '₹0'}
              </p>
              <span className="text-[11px] text-[#8792a2] mt-0.5 block">Worker Hajri Wages</span>
            </div>

            <div className="p-4">
              <span className="text-[12px] font-medium text-[#697386] block">Active sites</span>
              <p className="text-[18px] font-semibold text-[#1a1f36] mt-1 tabular-nums">{sites.length} Projects</p>
              <span className="text-[11px] text-[#8792a2] mt-0.5 block">Live in Averox</span>
            </div>
          </div>

          {/* Section Header */}
          <div className="bg-white rounded-lg border border-[#e3e8ee] p-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-[16px] font-semibold text-[#1a1f36] tracking-tight">
                  Site-Wise Budget &amp; Cash P&amp;L Analysis
                </h2>
                <p className="text-[12.5px] text-[#697386] mt-0.5">
                  Track whether each of your {sites.length} sites is cash-positive (self-funded by client milestones) or burning your own capital.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  onClick={() => handleOpenMaterialModal()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white text-[12.5px] font-medium transition-colors"
                >
                  <Package className="w-3.5 h-3.5" />
                  <span>+ Inward Material</span>
                </button>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#8792a2] absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="Filter site name or code..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-8 pr-3 py-1.5 rounded-md border border-[#d8dee4] text-[12.5px] text-[#1a1f36] placeholder-[#8792a2] focus:outline-none focus:border-[#635bff] w-52 sm:w-64"
                  />
                </div>

                <button
                  onClick={loadData}
                  disabled={loading}
                  className="p-2 rounded-md border border-[#d8dee4] hover:bg-[#f7f9fc] text-[#4f566b] transition-colors"
                  title="Refresh Data"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>
          </div>

          {/* Individual Site Cards */}
          {loading ? (
            <div className="py-12 text-center text-[13px] text-[#697386] bg-white rounded-lg border border-[#e3e8ee]">
              Loading site budget &amp; cash burn metrics...
            </div>
          ) : filteredMetrics.length === 0 ? (
            <div className="py-12 text-center bg-white rounded-lg border border-[#e3e8ee] p-8 space-y-2">
              <Building2 className="w-8 h-8 text-[#a3acb9] mx-auto" />
              <h3 className="text-[14px] font-semibold text-[#1a1f36]">No Construction Sites Found</h3>
              <p className="text-[12.5px] text-[#697386]">Add sites in the Sites section to begin tracking live budget and cash P&amp;L.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredMetrics.map((m) => (
                <div
                  key={m.site.id}
                  className="bg-white rounded-lg border border-[#e3e8ee] p-5 space-y-5 hover:border-[#cfd7df] transition-colors"
                >
                  {/* Top Row */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[12px] font-semibold bg-[#f5f3ff] text-[#635bff] border border-[#e0dcff]">
                          <span className="uppercase">{m.code}</span>
                          <span className="text-[#a39dff]">•</span>
                          <span>{m.site.name}</span>
                        </span>

                        {m.tradeCategory ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-[12px] font-medium text-[#3c4257] bg-[#f7f9fc] border border-[#e3e8ee]">
                            {m.tradeCategory}
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11.5px] font-medium text-[#697386] bg-[#f7f9fc] border border-[#e3e8ee]">
                            {m.shiftCount > 0 ? `${m.uniqueWorkerCount} Workers Active` : 'Active Site'}
                          </span>
                        )}

                        {m.materialInwardsCount > 0 && (
                          <button
                            onClick={() => {
                              setFilterMaterialSiteId(m.site.id);
                              setActiveSubTab('material_imports');
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11.5px] font-medium text-[#9c6500] bg-[#fefaf0] border border-[#f5dfa6] hover:bg-[#fdf2d6] transition-colors"
                          >
                            <Package className="w-3 h-3" />
                            <span>{m.materialInwardsCount} Material Inwards</span>
                          </button>
                        )}
                      </div>

                      <p className="text-[12px] text-[#697386] mt-1.5">
                        Client:{' '}
                        {m.clientName ? (
                          <span className="font-medium text-[#1a1f36]">{m.clientName}</span>
                        ) : (
                          <span className="text-[#8792a2]">Not configured</span>
                        )}
                        {m.projectSize && <span> • {m.projectSize}</span>}
                        {m.site.address && <span className="text-[#8792a2]"> ({m.site.address})</span>}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleOpenEditBudget(m)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#d8dee4] bg-white hover:bg-[#f7f9fc] text-[#3c4257] text-[12px] font-medium transition-colors"
                        title="Edit Contract & Budget Settings"
                      >
                        <Pencil className="w-3 h-3 text-[#697386]" />
                        <span>{m.contractBooking > 0 ? 'Edit Budget' : 'Configure Budget'}</span>
                      </button>
                    </div>
                  </div>

                  {/* 4 KPI Columns */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-[#e3e8ee]">
                    <div>
                      <span className="text-[12px] font-medium text-[#697386] block">Total contract booking</span>
                      <div className="text-[20px] font-semibold text-[#1a1f36] mt-0.5 tabular-nums">
                        {m.contractBooking > 0 ? `₹${m.contractBooking.toLocaleString('en-IN')}` : '₹0'}
                      </div>
                      {m.contractBooking > 0 && (
                        <span className="text-[11px] text-[#697386] block mt-0.5 tabular-nums">
                          +{m.gstRate}% GST: ₹{m.gstAmount.toLocaleString('en-IN')} (Total: ₹{formatLakhsCr(m.contractWithGst)})
                        </span>
                      )}
                      {m.targetProfitAmount > 0 && (
                        <span className="text-[11px] font-medium text-[#00875a] block mt-0.5 tabular-nums">
                          Target Profit ({m.targetProfitPercent}% Base): ₹{m.targetProfitAmount.toLocaleString('en-IN')}
                        </span>
                      )}
                      <span className="text-[11.5px] text-[#8792a2] block mt-0.5">
                        {m.targetBudget > 0
                          ? `Target Budget: ₹${formatLakhsCr(m.targetBudget)}`
                          : m.contractBooking > 0
                            ? 'Target Budget: Unset'
                            : 'Contract Value Unset'}
                      </span>
                    </div>

                    <div>
                      <span className="text-[12px] font-medium text-[#697386] block">Client cash received</span>
                      <div className="text-[20px] font-semibold text-[#00875a] mt-0.5 tabular-nums">
                        {m.clientCashReceived > 0 ? `₹${m.clientCashReceived.toLocaleString('en-IN')}` : '₹0'}
                      </div>
                      <span className="text-[11.5px] text-[#697386] block mt-0.5">
                        {m.clientCashReceived > 0 && m.contractBooking > 0
                          ? `${m.percentCollected}% Milestone Collected`
                          : m.clientCashReceived > 0
                            ? 'Milestone Collected'
                            : 'No Client Receipts Logged'}
                      </span>
                    </div>

                    <div>
                      <span className="text-[12px] font-medium text-[#697386] block">Total spent to date</span>
                      <div className={`text-[20px] font-semibold mt-0.5 tabular-nums ${m.totalSpent > 0 ? 'text-[#c53030]' : 'text-[#1a1f36]'}`}>
                        ₹{m.totalSpent.toLocaleString('en-IN')}
                      </div>
                      <span className="text-[11.5px] text-[#697386] block mt-0.5">
                        {m.targetBudget > 0
                          ? `${m.percentBudgetUsed}% of Budget Used`
                          : m.totalSpent > 0
                            ? 'Actual Outflow to Date'
                            : 'No Expenses Logged Yet'}
                      </span>
                    </div>

                    <div>
                      <span className="text-[12px] font-medium text-[#697386] block">Current cash net position</span>
                      <div className={`text-[20px] font-semibold mt-0.5 tabular-nums ${m.status === 'healthy_surplus'
                        ? 'text-[#635bff]'
                        : m.status === 'self_funded' || m.status === 'burn_alert'
                          ? 'text-[#b7791f]'
                          : 'text-[#4f566b]'
                        }`}>
                        {m.netPosition < 0 ? `-₹${Math.abs(m.netPosition).toLocaleString('en-IN')}` : `₹${m.netPosition.toLocaleString('en-IN')}`}
                      </div>
                      <div className="flex items-center gap-1 mt-0.5">
                        {m.status === 'healthy_surplus' && (
                          <span className="text-[11.5px] font-medium text-[#00875a] inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Cash Positive (Healthy)</span>
                          </span>
                        )}
                        {m.status === 'self_funded' && (
                          <span className="text-[11.5px] font-medium text-[#b7791f] inline-flex items-center gap-1">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>Self-Funded / Capital Burn</span>
                          </span>
                        )}
                        {m.status === 'burn_alert' && (
                          <span className="text-[11.5px] font-medium text-[#c53030] inline-flex items-center gap-1">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>Overspent Deficit Alert</span>
                          </span>
                        )}
                        {m.status === 'no_financials' && (
                          <span className="text-[11.5px] text-[#8792a2]">No Transactions Logged</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Cost Burn Breakdown */}
                  <div className="bg-[#f7f9fc] rounded-md p-4 border border-[#e3e8ee] space-y-3">
                    <span className="text-[12px] font-semibold text-[#4f566b] block">Cost burn breakdown</span>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      <div className="space-y-0.5">
                        <span className="text-[11.5px] text-[#697386] block">Material Purchases &amp; Inwards</span>
                        <span className="text-[15px] font-semibold text-[#1a1f36] block tabular-nums">
                          ₹{m.materialSpent.toLocaleString('en-IN')}
                        </span>
                        <span className="text-[11px] text-[#8792a2] block">
                          {m.materialInwardsCount > 0 ? `${m.materialInwardsCount} Delivery Challans Logged` : 'No material bills logged'}
                        </span>
                      </div>

                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11.5px] text-[#697386] block">Labour &amp; Mistry Wages</span>
                          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[#f5f3ff] text-[#635bff]">Rates</span>
                        </div>
                        <span className="text-[15px] font-semibold text-[#1a1f36] block tabular-nums">
                          ₹{m.labourSpent.toLocaleString('en-IN')}
                        </span>
                        <span className="text-[11px] text-[#8792a2] block">
                          {m.shiftCount} shifts • {m.uniqueWorkerCount} workers
                        </span>
                      </div>

                      <div className="space-y-0.5">
                        <span className="text-[11.5px] text-[#697386] block">Thikedars (Ceiling/Polish)</span>
                        <span className="text-[15px] font-semibold text-[#1a1f36] block tabular-nums">
                          ₹{m.thikedarSpent.toLocaleString('en-IN')}
                        </span>
                        <span className="text-[11px] text-[#8792a2] block">Equipment &amp; Contractors</span>
                      </div>

                      <div className="space-y-0.5">
                        <span className="text-[11.5px] text-[#697386] block">Site Petty &amp; Debris</span>
                        <span className="text-[15px] font-semibold text-[#1a1f36] block tabular-nums">
                          ₹{m.pettySpent.toLocaleString('en-IN')}
                        </span>
                        <span className="text-[11px] text-[#8792a2] block">Disposal &amp; Local Kharcha</span>
                      </div>
                    </div>

                    {m.recentInwards.length > 0 && (
                      <div className="pt-3 border-t border-[#e3e8ee] mt-2">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-[11.5px] font-medium text-[#3c4257] flex items-center gap-1.5">
                            <Truck className="w-3.5 h-3.5 text-[#9c6500]" />
                            <span>Recent Material Shipments for {m.site.name}:</span>
                          </span>
                          <button
                            onClick={() => {
                              setFilterMaterialSiteId(m.site.id);
                              setActiveSubTab('material_imports');
                            }}
                            className="text-[11.5px] font-medium text-[#635bff] hover:text-[#5469d4]"
                          >
                            View All ({m.materialInwardsCount}) →
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          {m.recentInwards.map((inw) => (
                            <div key={inw.id} className="bg-white rounded-md p-2.5 border border-[#e3e8ee] text-[12px]">
                              <div className="flex items-center justify-between font-medium text-[#1a1f36] truncate">
                                <span className="truncate">{inw.materialName}</span>
                                <span className="text-[#00875a] font-semibold tabular-nums">₹{inw.amount.toLocaleString('en-IN')}</span>
                              </div>
                              <div className="text-[11px] text-[#697386] flex items-center justify-between mt-0.5">
                                <span className="truncate">{inw.quantity} • {inw.vendorName}</span>
                                <span className="tabular-nums">{inw.date}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      onClick={() => handleOpenMaterialModal(m.site)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white hover:bg-[#fefaf0] text-[#9c6500] border border-[#f5dfa6] text-[12px] font-medium transition-colors"
                    >
                      <Package className="w-3.5 h-3.5" />
                      <span>+ Inward Material</span>
                    </button>

                    <button
                      onClick={() => {
                        setMilestoneSite(m.site);
                        setMilestoneAmount('');
                        setMilestoneNotes('');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white hover:bg-[#eefcf6] text-[#00875a] border border-[#bcead5] text-[12px] font-medium transition-colors"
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
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white hover:bg-[#f5f3ff] text-[#635bff] border border-[#e0dcff] text-[12px] font-medium transition-colors"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" />
                      <span>+ Record Site Expense</span>
                    </button>

                    <Link
                      href={`/sites/${m.site.id}/attendance?tab=transactions`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white hover:bg-[#f7f9fc] text-[#3c4257] border border-[#d8dee4] text-[12px] font-medium transition-colors"
                    >
                      <Receipt className="w-3.5 h-3.5 text-[#697386]" />
                      <span>View Site Transactions</span>
                    </Link>

                    <button
                      type="button"
                      onClick={() =>
                        generateSiteTransactionsPdf({
                          site: m.site,
                          payments,
                          materialInwards,
                          attendanceRecords,
                          workers,
                          includeAttendance: true,
                          mode: 'download',
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white hover:bg-[#f7f9fc] text-[#1a1f36] border border-[#d8dee4] text-[12px] font-medium transition-colors"
                      title="Download Excel-style PDF transaction statement to send to client"
                    >
                      <Download className="w-3.5 h-3.5 text-[#635bff]" />
                      <span>Export PDF</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        generateSiteTransactionsPdf({
                          site: m.site,
                          payments,
                          materialInwards,
                          attendanceRecords,
                          workers,
                          includeAttendance: true,
                          mode: 'print',
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white hover:bg-[#f7f9fc] text-[#4f566b] border border-[#d8dee4] text-[12px] font-medium transition-colors"
                      title="Open clean PDF statement for printing (no UI buttons)"
                    >
                      <Printer className="w-3.5 h-3.5 text-[#697386]" />
                      <span>Print PDF</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* VIEW B: MATERIAL IMPORTS & INWARD REGISTER TAB */}
      {activeSubTab === 'material_imports' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-4 bg-white rounded-lg border border-[#e3e8ee] divide-y md:divide-y-0 md:divide-x divide-[#e3e8ee]">
            <div className="p-4">
              <span className="text-[12px] font-medium text-[#697386] block">Total material value</span>
              <p className="text-[20px] font-semibold text-[#1a1f36] mt-1 tabular-nums">
                ₹{materialTotals.overallTotal.toLocaleString('en-IN')}
              </p>
              <span className="text-[11px] text-[#8792a2] mt-0.5 block">All inward challans across sites</span>
            </div>

            <div className="p-4">
              <span className="text-[12px] font-medium text-[#697386] block">Today&apos;s material inward</span>
              <p className="text-[20px] font-semibold text-[#00875a] mt-1 tabular-nums">
                ₹{materialTotals.todayTotal.toLocaleString('en-IN')}
              </p>
              <span className="text-[11px] text-[#8792a2] mt-0.5 block">Arrived today ({getTodayDateString()})</span>
            </div>

            <div className="p-4">
              <span className="text-[12px] font-medium text-[#697386] block">Total deliveries / challans</span>
              <p className="text-[20px] font-semibold text-[#635bff] mt-1 tabular-nums">
                {materialTotals.totalCount} Shipments
              </p>
              <span className="text-[11px] text-[#8792a2] mt-0.5 block">Verified at site gates</span>
            </div>

            <div className="p-4">
              <span className="text-[12px] font-medium text-[#697386] block">Sites supplied</span>
              <p className="text-[20px] font-semibold text-[#1a1f36] mt-1 tabular-nums">
                {materialTotals.sitesSupplied} Projects
              </p>
              <span className="text-[11px] text-[#8792a2] mt-0.5 block">Receiving materials</span>
            </div>
          </div>

          <div className="bg-white rounded-lg border border-[#e3e8ee] p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-[16px] font-semibold text-[#1a1f36] tracking-tight flex items-center gap-2">
                  <Package className="w-4 h-4 text-[#635bff]" />
                  <span>Site Material Imports &amp; Inward Register</span>
                </h2>
                <p className="text-[12.5px] text-[#697386] mt-0.5">
                  Add daily material shipments (cement, steel, sand, tiles) per site with challan numbers, quantity, and cost.
                </p>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  onClick={() => handleOpenMaterialModal()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white text-[12.5px] font-medium transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Inward Material to Site</span>
                </button>

                <button
                  onClick={loadData}
                  disabled={loading}
                  className="p-2 rounded-md border border-[#d8dee4] hover:bg-[#f7f9fc] text-[#4f566b] transition-colors"
                  title="Refresh Material Inwards"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-[#e3e8ee]">
              <div>
                <label className="block text-[12px] font-medium text-[#4f566b] mb-1">Filter by Site</label>
                <select
                  value={filterMaterialSiteId}
                  onChange={(e) => setFilterMaterialSiteId(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-md border border-[#d8dee4] text-[12.5px] font-medium text-[#1a1f36] bg-white focus:outline-none focus:border-[#635bff]"
                >
                  <option value="all">All Construction Sites ({materialInwards.length})</option>
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#4f566b] mb-1">Filter by Date</label>
                <div className="flex items-center gap-2">
                  <input
                    type="date"
                    value={filterMaterialDate}
                    onChange={(e) => setFilterMaterialDate(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-md border border-[#d8dee4] text-[12.5px] text-[#1a1f36] bg-white focus:outline-none focus:border-[#635bff]"
                  />
                  {filterMaterialDate && (
                    <button
                      onClick={() => setFilterMaterialDate('')}
                      className="px-2.5 py-1.5 rounded-md border border-[#d8dee4] bg-white hover:bg-[#f7f9fc] text-[12px] text-[#4f566b] font-medium"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#4f566b] mb-1">Search Inward Register</label>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#8792a2] absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="Search material, vendor, challan..."
                    value={materialSearchQuery}
                    onChange={(e) => setMaterialSearchQuery(e.target.value)}
                    className="w-full pl-8 pr-3 py-1.5 rounded-md border border-[#d8dee4] text-[12.5px] text-[#1a1f36] placeholder-[#8792a2] focus:outline-none focus:border-[#635bff]"
                  />
                </div>
              </div>
            </div>
          </div>

          {loading ? (
            <div className="py-12 text-center text-[13px] text-[#697386] bg-white rounded-lg border border-[#e3e8ee]">
              Loading material delivery challans...
            </div>
          ) : filteredMaterialInwards.length === 0 ? (
            <div className="py-12 text-center bg-white rounded-lg border border-[#e3e8ee] p-8 space-y-2.5">
              <Package className="w-10 h-10 text-[#a3acb9] mx-auto" />
              <h3 className="text-[14px] font-semibold text-[#1a1f36]">No Material Inwards Recorded</h3>
              <p className="text-[12.5px] text-[#697386]">
                {filterMaterialSiteId !== 'all' || filterMaterialDate || materialSearchQuery
                  ? 'No inward entries match your active filters. Try clearing filters.'
                  : 'Click "Inward Material to Site" to log your first incoming shipment.'}
              </p>
              <button
                onClick={() => handleOpenMaterialModal()}
                className="mt-2 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white text-[12.5px] font-medium"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Inward Material</span>
              </button>
            </div>
          ) : (
            <div className="bg-white rounded-lg border border-[#e3e8ee] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[12.5px] text-[#3c4257]">
                  <thead className="bg-[#f7f9fc] text-[#697386] text-[11.5px] font-medium border-b border-[#e3e8ee]">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">Date &amp; Site</th>
                      <th className="py-2.5 px-4 font-medium">Material Details</th>
                      <th className="py-2.5 px-4 font-medium">Quantity</th>
                      <th className="py-2.5 px-4 font-medium">Supplier / Vendor</th>
                      <th className="py-2.5 px-4 font-medium">Challan / Vehicle</th>
                      <th className="py-2.5 px-4 font-medium">Total Amount</th>
                      <th className="py-2.5 px-4 font-medium">Status</th>
                      <th className="py-2.5 px-4 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e3e8ee]">
                    {filteredMaterialInwards.map((item) => (
                      <tr key={item.id} className="hover:bg-[#f7f9fc] transition-colors">
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="font-medium text-[#1a1f36] block tabular-nums">{item.date}</span>
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#635bff] bg-[#f5f3ff] px-2 py-0.5 rounded mt-0.5">
                            {item.siteName}
                          </span>
                        </td>

                        <td className="py-3 px-4">
                          <span className="font-medium text-[#1a1f36] block">{item.materialName}</span>
                          <span className="text-[11px] text-[#697386] block">{item.category || 'General'}</span>
                        </td>

                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="font-mono text-[12px] font-medium text-[#1a1f36] bg-[#f7f9fc] border border-[#e3e8ee] px-2 py-0.5 rounded">
                            {item.quantity}
                          </span>
                        </td>

                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="font-medium text-[#1a1f36] block">{item.vendorName}</span>
                          {item.receivedBy && (
                            <span className="text-[11px] text-[#697386] block">Recv: {item.receivedBy}</span>
                          )}
                        </td>

                        <td className="py-3 px-4 whitespace-nowrap font-mono text-[11.5px] text-[#4f566b]">
                          {item.challanNumber ? (
                            <span className="block font-medium">Challan: {item.challanNumber}</span>
                          ) : (
                            <span className="text-[#8792a2] block">No challan no</span>
                          )}
                          {item.vehicleNumber && (
                            <span className="text-[11px] text-[#697386] block">Veh: {item.vehicleNumber}</span>
                          )}
                        </td>

                        <td className="py-3 px-4 whitespace-nowrap tabular-nums">
                          <span className="text-[13px] font-semibold text-[#1a1f36]">
                            ₹{item.amount.toLocaleString('en-IN')}
                          </span>
                        </td>

                        <td className="py-3 px-4 whitespace-nowrap">
                          {item.paymentStatus === 'paid' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-[#eefcf6] text-[#00875a] border border-[#bcead5]">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Paid</span>
                            </span>
                          ) : item.paymentStatus === 'credit' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-[#fefaf0] text-[#9c6500] border border-[#f5dfa6]">
                              <AlertTriangle className="w-3 h-3" />
                              <span>Credit / Due</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-[#f5f3ff] text-[#635bff] border border-[#e0dcff]">
                              <span>Partial</span>
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            onClick={() => handleDeleteMaterialInward(item.id, item.materialName)}
                            className="p-1.5 rounded-md text-[#8792a2] hover:text-[#c53030] hover:bg-[#fff5f5] transition-colors"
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

      {/* VIEW C: CASH FLOW FORECAST TAB */}
      {activeSubTab === 'forecast' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 bg-white rounded-lg border border-[#e3e8ee] divide-y lg:divide-y-0 lg:divide-x divide-[#e3e8ee]">
            <div className="p-4">
              <span className="text-[12px] font-medium text-[#697386] block">
                Projected outflow ({forecastHorizon === '7_days' ? '7 days' : forecastHorizon === '15_days' ? '15 days' : '30 days'})
              </span>
              <p className="text-[20px] font-semibold text-[#1a1f36] mt-1 tabular-nums">
                ₹{forecastData.totalProjectedOutflow.toLocaleString('en-IN')}
              </p>
              <span className="text-[11px] text-[#8792a2] mt-0.5 block">Estimated labour &amp; material burn</span>
            </div>

            <div className="p-4">
              <span className="text-[12px] font-medium text-[#697386] block">Daily cash burn run-rate</span>
              <p className="text-[20px] font-semibold text-[#635bff] mt-1 tabular-nums">
                ₹{forecastData.totalDailyBurn.toLocaleString('en-IN')}<span className="text-[11px] font-normal text-[#697386]"> /day</span>
              </p>
              <span className="text-[11px] text-[#8792a2] mt-0.5 block">Active site wages &amp; daily supply</span>
            </div>

            <div className="p-4">
              <span className="text-[12px] font-medium text-[#697386] block">Pending client receivables</span>
              <p className="text-[20px] font-semibold text-[#00875a] mt-1 tabular-nums">
                {forecastData.totalPendingReceivables > 0 ? `₹${formatLakhsCr(forecastData.totalPendingReceivables)}` : '₹0'}
              </p>
              <span className="text-[11px] text-[#8792a2] mt-0.5 block">Unbilled contract milestones</span>
            </div>

            <div className="p-4">
              <span className="text-[12px] font-medium text-[#697386] block">Cash runway</span>
              <p className="text-[20px] font-semibold text-[#b7791f] mt-1 tabular-nums">
                {forecastData.runwayDays > 0 ? `${forecastData.runwayDays} Days` : overallTotals.netFreeCash > 0 ? 'Surplus Cash' : 'Capital Needed'}
              </p>
              <span className="text-[11px] text-[#8792a2] mt-0.5 block">
                {forecastData.runwayDays > 0 ? 'Before next milestone funding' : 'Immediate client inflow required'}
              </span>
            </div>

            <div className="p-4 col-span-2 md:col-span-1">
              <span className="text-[12px] font-medium text-[#697386] block">Forecast horizon</span>
              <p className="text-[20px] font-semibold text-[#1a1f36] mt-1 tabular-nums">
                {forecastData.horizonDays} Days
              </p>
              <span className="text-[11px] text-[#8792a2] mt-0.5 block">Working capital planning window</span>
            </div>
          </div>

          <div className="bg-white rounded-lg border border-[#e3e8ee] p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-[16px] font-semibold text-[#1a1f36] tracking-tight flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-[#00875a]" />
                  <span>Site Cash Flow &amp; Working Capital Forecast</span>
                </h2>
                <p className="text-[12.5px] text-[#697386] mt-0.5">
                  Predict upcoming cash requirements, weekly wage liabilities, and client milestone timings.
                </p>
              </div>

              <div className="flex items-center gap-1 p-0.5 bg-[#f7f9fc] border border-[#e3e8ee] rounded-md">
                {(['7_days', '15_days', '30_days'] as const).map((h) => (
                  <button
                    key={h}
                    onClick={() => setForecastHorizon(h)}
                    className={`px-3 py-1 rounded text-[12px] font-medium transition-colors ${forecastHorizon === h
                      ? 'bg-white text-[#635bff] border border-[#e3e8ee]'
                      : 'text-[#697386] hover:text-[#1a1f36]'
                      }`}
                  >
                    {h === '7_days' ? '7 Days' : h === '15_days' ? '15 Days' : '30 Days'}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-[#e3e8ee]">
              <div className="bg-[#f7f9fc] rounded-md p-4 border border-[#e3e8ee]">
                <div className="flex items-center justify-between">
                  <span className="text-[12.5px] font-medium text-[#3c4257] flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-[#635bff]" />
                    <span>Projected Labour Wage Obligation</span>
                  </span>
                  <span className="text-[11px] font-medium text-[#635bff] bg-[#f5f3ff] border border-[#e0dcff] px-2 py-0.5 rounded">
                    {forecastData.horizonDays} Days
                  </span>
                </div>
                <div className="text-[20px] font-semibold text-[#1a1f36] mt-2 tabular-nums">
                  ₹{forecastData.totalProjectedLabour.toLocaleString('en-IN')}
                </div>
                <p className="text-[11.5px] text-[#697386] mt-1">
                  Estimated worker wages across active construction sites based on real daily rates.
                </p>
              </div>

              <div className="bg-[#f7f9fc] rounded-md p-4 border border-[#e3e8ee]">
                <div className="flex items-center justify-between">
                  <span className="text-[12.5px] font-medium text-[#3c4257] flex items-center gap-1.5">
                    <Package className="w-4 h-4 text-[#9c6500]" />
                    <span>Projected Material &amp; Supplier Inwards</span>
                  </span>
                  <span className="text-[11px] font-medium text-[#9c6500] bg-[#fefaf0] border border-[#f5dfa6] px-2 py-0.5 rounded">
                    {forecastData.horizonDays} Days
                  </span>
                </div>
                <div className="text-[20px] font-semibold text-[#1a1f36] mt-2 tabular-nums">
                  ₹{forecastData.totalProjectedMaterial.toLocaleString('en-IN')}
                </div>
                <p className="text-[11.5px] text-[#697386] mt-1">
                  Estimated material deliveries based on current site consumption run-rates.
                </p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg border border-[#e3e8ee] overflow-hidden">
            <div className="p-4 border-b border-[#e3e8ee] flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[14px] font-semibold text-[#1a1f36]">
                  Site-Wise {forecastData.horizonDays}-Day Cash Flow &amp; Margin Projections
                </h3>
                <p className="text-[12px] text-[#697386] mt-0.5">
                  Detailed projection for each active site based on workforce size and burn rate.
                </p>
              </div>
              <div className="text-[12px] font-medium text-[#4f566b] bg-[#f7f9fc] border border-[#e3e8ee] px-2.5 py-1 rounded tabular-nums">
                Last {forecastData.horizonDays}d Actual: <span className="font-semibold text-[#1a1f36]">₹{forecastData.totalLastHorizonOutflow.toLocaleString('en-IN')}</span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-[12.5px] text-[#3c4257]">
                <thead className="bg-[#f7f9fc] text-[#697386] text-[11.5px] font-medium border-b border-[#e3e8ee]">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Site Name</th>
                    <th className="py-2.5 px-4 font-medium">Est. Daily Burn</th>
                    <th className="py-2.5 px-4 font-medium">Last {forecastData.horizonDays}-Day Outflow</th>
                    <th className="py-2.5 px-4 font-medium">Projected {forecastData.horizonDays}-Day Outflow</th>
                    <th className="py-2.5 px-4 font-medium">Pending Receivables</th>
                    <th className="py-2.5 px-4 font-medium">Contract Booking</th>
                    <th className="py-2.5 px-4 font-medium">Est. Final Margin</th>
                    <th className="py-2.5 px-4 text-right font-medium">Forecast Health</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e3e8ee]">
                  {forecastData.siteForecasts.map((siteF) => (
                    <tr key={siteF.site.id} className="hover:bg-[#f7f9fc] transition-colors">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="font-medium text-[#1a1f36] block">{siteF.site.name}</span>
                        <span className="text-[11px] text-[#697386] block font-mono">
                          {siteF.code} • {siteF.shiftCount} shifts recorded
                        </span>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap tabular-nums">
                        <span className="font-medium text-[#1a1f36]">
                          {siteF.dailyBurn > 0 ? `₹${siteF.dailyBurn.toLocaleString('en-IN')}/day` : '₹0/day'}
                        </span>
                        <span className="text-[11px] text-[#697386] block">
                          Labour: ₹{siteF.avgDailyLabour.toLocaleString('en-IN')}
                        </span>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap tabular-nums">
                        <span className="font-semibold text-[#1a1f36] block">
                          ₹{siteF.lastHorizonOutflow.toLocaleString('en-IN')}
                        </span>
                        <span className="text-[11px] text-[#697386] block">
                          Lab: ₹{siteF.lastHorizonLabour.toLocaleString('en-IN')} • Mat: ₹{siteF.lastHorizonMaterial.toLocaleString('en-IN')}
                        </span>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap tabular-nums">
                        <span className="font-semibold text-[#c53030] block">
                          ₹{siteF.projectedTotalOutflow.toLocaleString('en-IN')}
                        </span>
                        <span className="text-[11px] text-[#697386] block">
                          Wages: ₹{siteF.projectedLabour.toLocaleString('en-IN')}
                        </span>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap tabular-nums">
                        <span className="font-semibold text-[#00875a] block">
                          {siteF.pendingContractReceivable > 0 ? `₹${siteF.pendingContractReceivable.toLocaleString('en-IN')}` : '₹0'}
                        </span>
                        <span className="text-[11px] text-[#697386] block">
                          Collected: ₹{siteF.clientCashReceived.toLocaleString('en-IN')}
                        </span>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap tabular-nums">
                        <span className="font-medium text-[#1a1f36] block">
                          {siteF.contractBooking > 0 ? `₹${siteF.contractBooking.toLocaleString('en-IN')}` : 'Unset'}
                        </span>
                        {siteF.contractBooking > 0 && (
                          <span className="text-[11px] text-[#697386] block">
                            +{siteF.gstRate}% Tax: ₹{siteF.gstAmount.toLocaleString('en-IN')}
                          </span>
                        )}
                        <span className="text-[11px] text-[#8792a2] block">
                          Target: {siteF.targetBudget > 0 ? `₹${formatLakhsCr(siteF.targetBudget)}` : 'Unset'}
                        </span>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap tabular-nums">
                        {siteF.contractBooking > 0 ? (
                          <>
                            <span className={`font-semibold block ${siteF.estimatedFinalMargin >= 0 ? 'text-[#00875a]' : 'text-[#c53030]'}`}>
                              {siteF.estimatedFinalMargin >= 0 ? `+₹${siteF.estimatedFinalMargin.toLocaleString('en-IN')}` : `-₹${Math.abs(siteF.estimatedFinalMargin).toLocaleString('en-IN')}`}
                            </span>
                            <span className="text-[11px] text-[#697386] block">
                              Proj: {siteF.marginPercent}% (Excl. GST)
                            </span>
                            {siteF.targetProfitAmount > 0 && (
                              <span className="text-[11px] font-medium text-[#635bff] block">
                                Target Profit ({siteF.targetProfitPercent}%): ₹{siteF.targetProfitAmount.toLocaleString('en-IN')}
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="text-[#8792a2]">No Contract Set</span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {(() => {
                          const marginBenchmark = siteF.targetProfitPercent > 0 ? siteF.targetProfitPercent : 15;
                          if (siteF.contractBooking > 0 && siteF.marginPercent >= marginBenchmark) {
                            return (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-[#eefcf6] text-[#00875a] border border-[#bcead5]">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>
                                  {siteF.targetProfitPercent > 0
                                    ? `On Target (~${siteF.marginPercent}%)`
                                    : `Profitable (~${siteF.marginPercent}%)`}
                                </span>
                              </span>
                            );
                          }
                          if (siteF.contractBooking > 0 && siteF.marginPercent >= 0) {
                            return (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-[#fefaf0] text-[#9c6500] border border-[#f5dfa6]">
                                <AlertTriangle className="w-3 h-3" />
                                <span>
                                  {siteF.targetProfitPercent > 0
                                    ? `Below ${siteF.targetProfitPercent}% Target (${siteF.marginPercent}%)`
                                    : `Tight Margin (${siteF.marginPercent}%)`}
                                </span>
                              </span>
                            );
                          }
                          if (siteF.contractBooking > 0) {
                            return (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-[#fff5f5] text-[#c53030] border border-[#fed7d7]">
                                <AlertTriangle className="w-3 h-3" />
                                <span>Deficit Alert</span>
                              </span>
                            );
                          }
                          return (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-[#f7f9fc] text-[#697386] border border-[#e3e8ee]">
                              <span>Contract Unset</span>
                            </span>
                          );
                        })()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: INWARD MATERIAL TO SITE */}
      {showMaterialModal && (
        <div className="fixed inset-0 z-50 bg-[#0a2540]/35 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-lg max-w-lg w-full p-6 shadow-lg border border-[#e3e8ee] space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[#e3e8ee]">
              <div>
                <span className="text-[11px] font-medium text-[#697386]">Site Inventory &amp; Supplies</span>
                <h3 className="text-[16px] font-semibold text-[#1a1f36] flex items-center gap-2">
                  <Package className="w-4 h-4 text-[#635bff]" />
                  <span>Inward Material to Site</span>
                </h3>
              </div>
              <button
                onClick={() => setShowMaterialModal(false)}
                className="p-1.5 rounded-md text-[#697386] hover:text-[#1a1f36] hover:bg-[#f7f9fc]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleMaterialInwardSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#3c4257] mb-1">Select Construction Site *</label>
                  <select
                    required
                    value={inwardSiteId}
                    onChange={(e) => setInwardSiteId(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-md border border-[#d8dee4] text-[13px] text-[#1a1f36] bg-white focus:outline-none focus:border-[#635bff]"
                  >
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-[#3c4257] mb-1">Arrival Date *</label>
                  <input
                    type="date"
                    required
                    value={inwardDate}
                    onChange={(e) => setInwardDate(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-md border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#3c4257] mb-1">Material Item Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Ultratech Cement 53G"
                    value={inwardMaterialName}
                    onChange={(e) => setInwardMaterialName(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-md border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                  />
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-[#3c4257] mb-1">Category</label>
                  <select
                    value={inwardCategory}
                    onChange={(e) => setInwardCategory(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-md border border-[#d8dee4] text-[13px] text-[#1a1f36] bg-white focus:outline-none focus:border-[#635bff]"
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

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#3c4257] mb-1">Quantity Received *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 50 Bags / 2.5 MT"
                    value={inwardQuantity}
                    onChange={(e) => setInwardQuantity(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-md border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                  />
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-[#3c4257] mb-1">Total Amount (₹) *</label>
                  <div className="relative">
                    <span className="absolute left-3 top-1.5 text-[#8792a2] font-medium text-[13px]">₹</span>
                    <input
                      type="number"
                      step="any"
                      required
                      min="1"
                      placeholder="e.g. 19000"
                      value={inwardAmount}
                      onChange={(e) => setInwardAmount(e.target.value)}
                      className="w-full pl-7 pr-3 py-1.5 rounded-md border border-[#d8dee4] text-[13px] font-medium text-[#1a1f36] tabular-nums focus:outline-none focus:border-[#635bff]"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#3c4257] mb-1">Supplier / Vendor Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Aggarwal Building Material"
                    value={inwardVendorName}
                    onChange={(e) => setInwardVendorName(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-md border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                  />
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-[#3c4257] mb-1">Payment Status</label>
                  <select
                    value={inwardPaymentStatus}
                    onChange={(e) => setInwardPaymentStatus(e.target.value as any)}
                    className="w-full px-3 py-1.5 rounded-md border border-[#d8dee4] text-[13px] text-[#1a1f36] bg-white focus:outline-none focus:border-[#635bff]"
                  >
                    <option value="paid">Paid (Cash/Online)</option>
                    <option value="credit">Credit / Due (Udhaar)</option>
                    <option value="partial">Partially Paid</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#3c4257] mb-1">Delivery Challan / Bill No (Optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. CH-8902"
                    value={inwardChallanNo}
                    onChange={(e) => setInwardChallanNo(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-md border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff] font-mono"
                  />
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-[#3c4257] mb-1">Vehicle Reg No (Optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. DL 1L AA 4521"
                    value={inwardVehicleNo}
                    onChange={(e) => setInwardVehicleNo(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-md border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff] uppercase font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#3c4257] mb-1">Received By (Site Supervisor)</label>
                  <input
                    type="text"
                    placeholder="e.g. Ramesh Supervisor"
                    value={inwardReceivedBy}
                    onChange={(e) => setInwardReceivedBy(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-md border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                  />
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-[#3c4257] mb-1">Notes / Remarks</label>
                  <input
                    type="text"
                    placeholder="e.g. Unloaded at Block B"
                    value={inwardNotes}
                    onChange={(e) => setInwardNotes(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-md border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#e3e8ee]">
                <button
                  type="button"
                  onClick={() => setShowMaterialModal(false)}
                  className="px-3.5 py-1.5 rounded-md border border-[#d8dee4] bg-white hover:bg-[#f7f9fc] text-[12.5px] font-medium text-[#3c4257]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingMaterial}
                  className="px-4 py-1.5 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white text-[12.5px] font-medium transition-colors disabled:opacity-50"
                >
                  {submittingMaterial ? 'Saving...' : 'Save Material Inward'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* OTHER MODALS: MILESTONE, EXPENSE & EDIT BUDGET */}
      {milestoneSite && (
        <div className="fixed inset-0 z-50 bg-[#0a2540]/35 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-lg max-w-md w-full p-6 shadow-lg border border-[#e3e8ee] space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-[#e3e8ee]">
              <div>
                <span className="text-[11px] font-medium text-[#00875a]">Client Milestone Inflow</span>
                <h3 className="text-[16px] font-semibold text-[#1a1f36]">Record Milestone Receipt</h3>
                <p className="text-[12px] text-[#697386] mt-0.5">{milestoneSite.name}</p>
              </div>
              <button
                onClick={() => setMilestoneSite(null)}
                className="p-1.5 rounded-md text-[#697386] hover:text-[#1a1f36] hover:bg-[#f7f9fc]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleMilestoneSubmit} className="space-y-4">
              <div>
                <label className="block text-[12px] font-medium text-[#3c4257] mb-1">Amount Received (₹) *</label>
                <div className="relative">
                  <span className="absolute left-3 top-1.5 text-[#8792a2] font-medium text-[13px]">₹</span>
                  <input
                    type="number"
                    step="any"
                    required
                    min="1"
                    placeholder="e.g. 500000"
                    value={milestoneAmount}
                    onChange={(e) => setMilestoneAmount(e.target.value)}
                    className="w-full pl-7 pr-3 py-1.5 rounded-md border border-[#d8dee4] text-[#1a1f36] text-[13.5px] font-medium tabular-nums focus:outline-none focus:border-[#635bff]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#3c4257] mb-1">Date Received *</label>
                  <input
                    type="date"
                    required
                    value={milestoneDate}
                    onChange={(e) => setMilestoneDate(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-md border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                  />
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-[#3c4257] mb-1">Payment Mode</label>
                  <select
                    value={milestoneMethod}
                    onChange={(e) => setMilestoneMethod(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-md border border-[#d8dee4] text-[13px] text-[#1a1f36] bg-white focus:outline-none focus:border-[#635bff]"
                  >
                    <option value="bank_transfer">Bank / NEFT / RTGS</option>
                    <option value="cheque">Cheque</option>
                    <option value="gpay">UPI / GPay</option>
                    <option value="cash">Cash</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#3c4257] mb-1">Milestone Description / Invoice Ref</label>
                <input
                  type="text"
                  placeholder="e.g. 1st Running Bill / Milestone 1"
                  value={milestoneNotes}
                  onChange={(e) => setMilestoneNotes(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-md border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#e3e8ee]">
                <button
                  type="button"
                  onClick={() => setMilestoneSite(null)}
                  className="px-3.5 py-1.5 rounded-md border border-[#d8dee4] bg-white hover:bg-[#f7f9fc] text-[12.5px] font-medium text-[#3c4257]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingMilestone}
                  className="px-4 py-1.5 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white text-[12.5px] font-medium transition-colors disabled:opacity-50"
                >
                  {submittingMilestone ? 'Recording...' : 'Save Milestone Receipt'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {expenseSite && (
        <div className="fixed inset-0 z-50 bg-[#0a2540]/35 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-lg max-w-md w-full p-6 shadow-lg border border-[#e3e8ee] space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-[#e3e8ee]">
              <div>
                <span className="text-[11px] font-medium text-[#635bff]">Site Expense Outflow</span>
                <h3 className="text-[16px] font-semibold text-[#1a1f36]">Record Site Expense</h3>
                <p className="text-[12px] text-[#697386] mt-0.5">{expenseSite.name}</p>
              </div>
              <button
                onClick={() => setExpenseSite(null)}
                className="p-1.5 rounded-md text-[#697386] hover:text-[#1a1f36] hover:bg-[#f7f9fc]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleExpenseSubmit} className="space-y-4">
              <div>
                <label className="block text-[12px] font-medium text-[#3c4257] mb-1">Expense Cost Category *</label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { k: 'material', label: 'Material Purchases' },
                    { k: 'wage', label: 'Labour / Wages' },
                    { k: 'contractor', label: 'Thikedars / Polish' },
                    { k: 'petty', label: 'Site Petty & Debris' },
                  ].map((c) => (
                    <button
                      key={c.k}
                      type="button"
                      onClick={() => setExpenseCategory(c.k as any)}
                      className={`py-2 px-3 rounded-md border text-[12px] font-medium text-left transition-colors ${expenseCategory === c.k
                        ? 'border-[#635bff] bg-[#f5f3ff] text-[#635bff]'
                        : 'border-[#d8dee4] text-[#4f566b] hover:bg-[#f7f9fc]'
                        }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#3c4257] mb-1">Expense Amount (₹) *</label>
                <div className="relative">
                  <span className="absolute left-3 top-1.5 text-[#8792a2] font-medium text-[13px]">₹</span>
                  <input
                    type="number"
                    step="any"
                    required
                    min="1"
                    placeholder="e.g. 25000"
                    value={expenseAmount}
                    onChange={(e) => setExpenseAmount(e.target.value)}
                    className="w-full pl-7 pr-3 py-1.5 rounded-md border border-[#d8dee4] text-[#1a1f36] text-[13.5px] font-medium tabular-nums focus:outline-none focus:border-[#635bff]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#3c4257] mb-1">Paid To / Vendor Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Aggarwal Hardware"
                    value={expensePaidTo}
                    onChange={(e) => setExpensePaidTo(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-md border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                  />
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-[#3c4257] mb-1">Payment Method</label>
                  <select
                    value={expenseMethod}
                    onChange={(e) => setExpenseMethod(e.target.value as PaymentMethod)}
                    className="w-full px-3 py-1.5 rounded-md border border-[#d8dee4] text-[13px] text-[#1a1f36] bg-white focus:outline-none focus:border-[#635bff]"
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
                  <label className="block text-[12px] font-medium text-[#3c4257] mb-1">Payment Date</label>
                  <input
                    type="date"
                    required
                    value={expenseDate}
                    onChange={(e) => setExpenseDate(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-md border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                  />
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-[#3c4257] mb-1">Bill / Voucher Notes</label>
                  <input
                    type="text"
                    placeholder="e.g. 50 bags cement"
                    value={expenseNotes}
                    onChange={(e) => setExpenseNotes(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-md border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#e3e8ee]">
                <button
                  type="button"
                  onClick={() => setExpenseSite(null)}
                  className="px-3.5 py-1.5 rounded-md border border-[#d8dee4] bg-white hover:bg-[#f7f9fc] text-[12.5px] font-medium text-[#3c4257]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingExpense}
                  className="px-4 py-1.5 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white text-[12.5px] font-medium transition-colors disabled:opacity-50"
                >
                  {submittingExpense ? 'Saving...' : 'Record Site Expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editBudgetSite && (
        <div className="fixed inset-0 z-50 bg-[#0a2540]/35 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-lg max-w-lg w-full p-6 shadow-lg border border-[#e3e8ee] space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[#e3e8ee]">
              <div>
                <span className="text-[11px] font-medium text-[#635bff]">Site Financial Setup</span>
                <h3 className="text-[16px] font-semibold text-[#1a1f36]">Configure Budget &amp; Contract</h3>
                <p className="text-[12px] text-[#697386] mt-0.5">{editBudgetSite.name}</p>
              </div>
              <button
                onClick={() => setEditBudgetSite(null)}
                className="p-1.5 rounded-md text-[#697386] hover:text-[#1a1f36] hover:bg-[#f7f9fc]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleEditBudgetSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#3c4257] mb-1">Project Code (Optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. DENTAL-W"
                    value={editCode}
                    onChange={(e) => setEditCode(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-md border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff] uppercase"
                  />
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-[#3c4257] mb-1">Trade Category (Optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. Interior Turnkey / Civil"
                    value={editTradeCategory}
                    onChange={(e) => setEditTradeCategory(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-md border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#3c4257] mb-1">Client Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Dental World Clinic"
                    value={editClientName}
                    onChange={(e) => setEditClientName(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-md border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                  />
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-[#3c4257] mb-1">Project Scope / Area</label>
                  <input
                    type="text"
                    placeholder="e.g. 2,400 sq ft"
                    value={editProjectSize}
                    onChange={(e) => setEditProjectSize(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-md border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                  />
                </div>
              </div>

              {(() => {
                const baseNum = parseFloat(editBookingAmount) || 0;
                const gstRateNum = editGstRate.trim() === '' ? 18 : Math.max(0, parseFloat(editGstRate) || 0);
                const taxNum = baseNum > 0 ? Math.round(baseNum * (gstRateNum / 100)) : 0;
                const grossWithTax = baseNum + taxNum;
                const rawMarginVal = Math.max(0, parseFloat(editProfitMarginValue) || 0);
                // Strictly compute profit margin on Base Amount (excluding GST)
                const profitNum =
                  editProfitMarginType === 'percent'
                    ? (baseNum > 0 && rawMarginVal > 0 ? Math.round(baseNum * (rawMarginVal / 100)) : 0)
                    : Math.round(rawMarginVal);
                const profitPctOnBase =
                  editProfitMarginType === 'percent'
                    ? rawMarginVal
                    : (baseNum > 0 && profitNum > 0 ? Math.round((profitNum / baseNum) * 1000) / 10 : 0);
                const impliedBudget = baseNum > 0 && profitNum > 0 ? Math.max(0, baseNum - profitNum) : 0;

                return (
                  <>
                    <div>
                      <label className="block text-[12px] font-medium text-[#3c4257] mb-1">
                        Contract Base Amount (Excl. GST) (₹)
                      </label>
                      <div className="relative">
                        <span className="absolute left-3 top-1.5 text-[#8792a2] font-medium text-[13px]">₹</span>
                        <input
                          type="number"
                          step="any"
                          placeholder="Enter base contract value (e.g. 4000000)"
                          value={editBookingAmount}
                          onChange={(e) => setEditBookingAmount(e.target.value)}
                          className="w-full pl-7 pr-3 py-1.5 rounded-md border border-[#d8dee4] text-[#1a1f36] text-[13.5px] font-medium tabular-nums focus:outline-none focus:border-[#635bff]"
                        />
                      </div>
                    </div>

                    {/* Tax / GST Fields */}
                    <div className="p-3 rounded-lg bg-[#f7f9fc] border border-[#e3e8ee] space-y-2.5">
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[12px] font-medium text-[#3c4257] mb-1">
                            Tax / GST (%)
                          </label>
                          <div className="relative">
                            <input
                              type="number"
                              step="any"
                              min="0"
                              placeholder="18"
                              value={editGstRate}
                              onChange={(e) => setEditGstRate(e.target.value)}
                              className="w-full pl-3 pr-7 py-1.5 rounded-md border border-[#d8dee4] bg-white text-[#1a1f36] text-[13px] font-medium tabular-nums focus:outline-none focus:border-[#635bff]"
                            />
                            <span className="absolute right-3 top-1.5 text-[#8792a2] font-medium text-[13px]">%</span>
                          </div>
                        </div>

                        <div>
                          <label className="block text-[12px] font-medium text-[#3c4257] mb-1">
                            Calculated Tax ({gstRateNum}% GST)
                          </label>
                          <div className="w-full px-3 py-1.5 rounded-md border border-[#e3e8ee] bg-white text-[#1a1f36] text-[13px] font-semibold tabular-nums">
                            ₹{taxNum.toLocaleString('en-IN')}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center justify-between text-[11.5px] text-[#697386] pt-1 border-t border-[#e3e8ee] tabular-nums">
                        <span>Gross Contract Total (Incl. {gstRateNum}% GST)</span>
                        <span className="font-semibold text-[#1a1f36]">₹{grossWithTax.toLocaleString('en-IN')}</span>
                      </div>
                    </div>

                    {/* Profit Margin (Calculated Strictly on Base Excl. GST) */}
                    <div className="p-3 rounded-lg bg-[#f5f3ff]/50 border border-[#e0dcff] space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-[12px] font-medium text-[#3c4257]">
                          Profit Margin (Excl. GST)
                        </label>
                        <div className="inline-flex rounded-md border border-[#d8dee4] bg-white p-0.5 text-[11px] font-medium">
                          <button
                            type="button"
                            onClick={() => {
                              if (editProfitMarginType !== 'percent') {
                                if (baseNum > 0 && rawMarginVal > 0) {
                                  setEditProfitMarginValue(String(Math.round((rawMarginVal / baseNum) * 1000) / 10));
                                }
                                setEditProfitMarginType('percent');
                              }
                            }}
                            className={`px-2 py-0.5 rounded transition-colors ${
                              editProfitMarginType === 'percent'
                                ? 'bg-[#635bff] text-white'
                                : 'text-[#4f566b] hover:text-[#1a1f36]'
                            }`}
                          >
                            % of Base
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (editProfitMarginType !== 'amount') {
                                if (baseNum > 0 && rawMarginVal > 0) {
                                  setEditProfitMarginValue(String(Math.round(baseNum * (rawMarginVal / 100))));
                                }
                                setEditProfitMarginType('amount');
                              }
                            }}
                            className={`px-2 py-0.5 rounded transition-colors ${
                              editProfitMarginType === 'amount'
                                ? 'bg-[#635bff] text-white'
                                : 'text-[#4f566b] hover:text-[#1a1f36]'
                            }`}
                          >
                            ₹ Value
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] text-[#697386] mb-1">
                            {editProfitMarginType === 'percent' ? 'Profit Margin (%)' : 'Profit Amount (₹)'}
                          </label>
                          <div className="relative">
                            {editProfitMarginType === 'amount' && (
                              <span className="absolute left-3 top-1.5 text-[#8792a2] font-medium text-[13px]">₹</span>
                            )}
                            <input
                              type="number"
                              step="any"
                              min="0"
                              placeholder={editProfitMarginType === 'percent' ? 'e.g. 15' : 'e.g. 600000'}
                              value={editProfitMarginValue}
                              onChange={(e) => setEditProfitMarginValue(e.target.value)}
                              className={`w-full py-1.5 rounded-md border border-[#d8dee4] bg-white text-[#1a1f36] text-[13px] font-medium tabular-nums focus:outline-none focus:border-[#635bff] ${
                                editProfitMarginType === 'amount' ? 'pl-7 pr-3' : 'pl-3 pr-7'
                              }`}
                            />
                            {editProfitMarginType === 'percent' && (
                              <span className="absolute right-3 top-1.5 text-[#8792a2] font-medium text-[13px]">%</span>
                            )}
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] text-[#697386] mb-1">
                            {editProfitMarginType === 'percent'
                              ? 'Calculated Profit (on Base)'
                              : 'Calculated Margin % (on Base)'}
                          </label>
                          <div className="w-full px-3 py-1.5 rounded-md border border-[#bcead5] bg-[#eefcf6] text-[#00875a] text-[13px] font-semibold tabular-nums">
                            {editProfitMarginType === 'percent'
                              ? `₹${profitNum.toLocaleString('en-IN')}`
                              : `${profitPctOnBase}%`}
                          </div>
                        </div>
                      </div>

                      <p className="text-[11px] text-[#697386] tabular-nums">
                        Calculated strictly on Base ₹{baseNum.toLocaleString('en-IN')} (excluding {gstRateNum}% GST).
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[12px] font-medium text-[#3c4257] mb-1">Target Expense Budget (₹)</label>
                        <div className="relative">
                          <span className="absolute left-3 top-1.5 text-[#8792a2] font-medium text-[13px]">₹</span>
                          <input
                            type="number"
                            step="any"
                            placeholder="Max planned expense budget"
                            value={editTargetBudget}
                            onChange={(e) => setEditTargetBudget(e.target.value)}
                            className="w-full pl-7 pr-3 py-1.5 rounded-md border border-[#d8dee4] text-[#1a1f36] text-[13px] font-medium tabular-nums focus:outline-none focus:border-[#635bff]"
                          />
                        </div>
                        {impliedBudget > 0 && (
                          <button
                            type="button"
                            onClick={() => setEditTargetBudget(String(impliedBudget))}
                            className="mt-1 text-[11px] text-[#635bff] hover:underline tabular-nums text-left"
                          >
                            Apply Base − Profit: ₹{impliedBudget.toLocaleString('en-IN')}
                          </button>
                        )}
                      </div>

                      <div>
                        <label className="block text-[12px] font-medium text-[#3c4257] mb-1">Client Cash Received to Date (₹)</label>
                        <div className="relative">
                          <span className="absolute left-3 top-1.5 text-[#8792a2] font-medium text-[13px]">₹</span>
                          <input
                            type="number"
                            step="any"
                            placeholder="Total received so far"
                            value={editCashReceived}
                            onChange={(e) => setEditCashReceived(e.target.value)}
                            className="w-full pl-7 pr-3 py-1.5 rounded-md border border-[#d8dee4] text-[#1a1f36] text-[13px] font-medium tabular-nums focus:outline-none focus:border-[#635bff]"
                          />
                        </div>
                      </div>
                    </div>
                  </>
                );
              })()}

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#e3e8ee]">
                <button
                  type="button"
                  onClick={() => setEditBudgetSite(null)}
                  className="px-3.5 py-1.5 rounded-md border border-[#d8dee4] bg-white hover:bg-[#f7f9fc] text-[12.5px] font-medium text-[#3c4257]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingEditBudget}
                  className="px-4 py-1.5 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white text-[12.5px] font-medium transition-colors disabled:opacity-50"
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
