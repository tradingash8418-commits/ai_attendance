'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import {
  Plus,
  Upload,
  Receipt,
  Search,
  RefreshCw,
  Sparkles,
  CheckCircle2,
  Trash2,
  Users,
  Building2,
  Wallet,
  Eye,
  X,
  FileText,
  ArrowLeftRight,
  Download,
  Printer,
  CalendarRange,
  Pencil,
  ExternalLink,
  Zap,
  TrendingUp,
  Package,
} from 'lucide-react';
import SiteBudgetAnalysis from '@/components/SiteBudgetAnalysis';
import { generateKhataLedgerPdf } from '@/lib/khata-pdf';
import { PaymentLedgerService, isClientMilestoneReceipt, sortPaymentsLatestFirst, type WorkerKhataSummary } from '@/services/payment-ledger.service';
import { PaymentOcrService } from '@/services/payment-ocr.service';
import { WorkersService } from '@/services/workers.service';
import { SitesService } from '@/services/sites.service';
import { SiteMaterialsService } from '@/services/site-materials.service';
import RecycleBinModal from '@/components/RecycleBinModal';
import WorkerProfileDossierModal from '@/components/WorkerProfileDossierModal';
import RazorpayXPayoutModal from '@/components/RazorpayXPayoutModal';
import { compressImageClient } from '@/lib/image-compress';
import { getTodayDateString, compareWorkerCodes } from '@/lib/formatters';
import type { PaymentLedgerEntry, PaymentCategory, PaymentMethod, ExtractedPaymentData } from '@/types/payment';
import type { Worker } from '@/types/worker';
import type { Site } from '@/types/site';
import type { SiteMaterialInward } from '@/types/material';


interface VendorSummary {
  vendorName: string;
  totalPaid: number;
  billsCount: number;
  latestDate: string;
  category: string;
  payments: PaymentLedgerEntry[];
}

export default function PaymentsPage() {
  const [activeTab, setActiveTab] = useState<'attendance' | 'worker_payments' | 'consolidated' | 'vendors' | 'ledger' | 'ocr' | 'site_budget'>('attendance');
  const [loading, setLoading] = useState<boolean>(true);
  const [summaries, setSummaries] = useState<WorkerKhataSummary[]>([]);
  const [payments, setPayments] = useState<PaymentLedgerEntry[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [materialInwards, setMaterialInwards] = useState<SiteMaterialInward[]>([]);
  const [selectedDossierWorker, setSelectedDossierWorker] = useState<Worker | null>(null);
  const [showRazorpayXModal, setShowRazorpayXModal] = useState<boolean>(false);
  const [razorpayXWorker, setRazorpayXWorker] = useState<Worker | null>(null);
  const dailyRate = 0;

  // Period / Date Range Filter for Month-End & Week-End Consolidated Sheet
  const [periodFilter, setPeriodFilter] = useState<'all' | 'this_month' | 'last_month' | 'this_week' | 'custom'>('all');
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');

  // Totals
  const [totalAdvances, setTotalAdvances] = useState<number>(0);
  const [totalHajri, setTotalHajri] = useState<number>(0);


  // Filters & Search
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  // Manual Entry Modal State
  const [showModal, setShowModal] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [recipientType, setRecipientType] = useState<'worker' | 'vendor'>('worker');
  const [selectedWorkerId, setSelectedWorkerId] = useState<string>('');
  const [formPaidTo, setFormPaidTo] = useState<string>('');
  const [formSiteId, setFormSiteId] = useState<string>('');
  const [formAmount, setFormAmount] = useState<string>('');
  const [formCategory, setFormCategory] = useState<PaymentCategory>('advance');
  const [formMethod, setFormMethod] = useState<PaymentMethod>('gpay');
  const [formDate, setFormDate] = useState<string>(getTodayDateString());
  const [formNotes, setFormNotes] = useState<string>('');
  const [formUpiId, setFormUpiId] = useState<string>('');
  const [formReceiptUrl, setFormReceiptUrl] = useState<string>('');
  const [modalSuccess, setModalSuccess] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  // OCR Upload State
  const [ocrAnalyzing, setOcrAnalyzing] = useState<boolean>(false);
  const [ocrImagePreview, setOcrImagePreview] = useState<string | null>(null);
  const [ocrResult, setOcrResult] = useState<ExtractedPaymentData | null>(null);
  const [ocrAmount, setOcrAmount] = useState<string>('');
  const [ocrPaidToName, setOcrPaidToName] = useState<string>('');
  const [ocrCategory, setOcrCategory] = useState<PaymentCategory>('vendor');
  const [ocrSaveSuccess, setOcrSaveSuccess] = useState<string | null>(null);

  // Receipt Preview Modal
  const [previewImage, setPreviewImage] = useState<string | null>(null);

  // Migration Modal State (Migrate between Vendor & Worker)
  const [migrationPayment, setMigrationPayment] = useState<PaymentLedgerEntry | null>(null);
  const [migrationTargetType, setMigrationTargetType] = useState<'worker' | 'vendor'>('worker');
  const [migrationWorkerMode, setMigrationWorkerMode] = useState<'registered' | 'temp'>('registered');
  const [migrationSelectedWorkerId, setMigrationSelectedWorkerId] = useState<string>('');
  const [migrationCustomName, setMigrationCustomName] = useState<string>('');
  const [migrationVendorCategory, setMigrationVendorCategory] = useState<PaymentCategory>('vendor');
  const [migrationSubmitting, setMigrationSubmitting] = useState<boolean>(false);

  // Recycle Bin Modal State
  const [showRecycleBin, setShowRecycleBin] = useState<boolean>(false);

  // Edit Payment Amount & Details Modal State
  const [editingPayment, setEditingPayment] = useState<PaymentLedgerEntry | null>(null);
  const [editAmount, setEditAmount] = useState<string>('');
  const [editPaidTo, setEditPaidTo] = useState<string>('');
  const [editCategory, setEditCategory] = useState<PaymentCategory>('advance');
  const [editMethod, setEditMethod] = useState<PaymentMethod>('gpay');
  const [editDate, setEditDate] = useState<string>('');
  const [editNotes, setEditNotes] = useState<string>('');
  const [editUpiId, setEditUpiId] = useState<string>('');
  const [editSubmitting, setEditSubmitting] = useState<boolean>(false);

  // Site Material Inward Modal State
  const [siteInwardVendor, setSiteInwardVendor] = useState<VendorSummary | null>(null);
  const [siteInwardPayment, setSiteInwardPayment] = useState<PaymentLedgerEntry | null>(null);
  const [siteInwardSelectedSiteId, setSiteInwardSelectedSiteId] = useState<string>('');
  const [siteInwardItemName, setSiteInwardItemName] = useState<string>('');
  const [siteInwardCategory, setSiteInwardCategory] = useState<string>('General Hardware');
  const [siteInwardApplyToAllBills, setSiteInwardApplyToAllBills] = useState<boolean>(true);
  const [siteInwardSubmitting, setSiteInwardSubmitting] = useState<boolean>(false);

  // Multi-Select State (Workers Payment, Vendor & Material Ledger, Full History)
  const [selectedWorkerPaymentIds, setSelectedWorkerPaymentIds] = useState<string[]>([]);
  const [selectedVendorKeys, setSelectedVendorKeys] = useState<string[]>([]);
  const [selectedLedgerPaymentIds, setSelectedLedgerPaymentIds] = useState<string[]>([]);

  // Bulk Migration Modal State
  const [bulkMigrationPayments, setBulkMigrationPayments] = useState<PaymentLedgerEntry[]>([]);
  const [bulkMigrationTargetType, setBulkMigrationTargetType] = useState<'worker' | 'vendor'>('vendor');
  const [bulkMigrationWorkerMode, setBulkMigrationWorkerMode] = useState<'preserve' | 'registered' | 'temp'>('preserve');
  const [bulkMigrationSelectedWorkerId, setBulkMigrationSelectedWorkerId] = useState<string>('');
  const [bulkMigrationCustomName, setBulkMigrationCustomName] = useState<string>('');
  const [bulkMigrationKeepNames, setBulkMigrationKeepNames] = useState<boolean>(true);
  const [bulkMigrationVendorCategory, setBulkMigrationVendorCategory] = useState<PaymentCategory>('vendor');
  const [bulkMigrationSubmitting, setBulkMigrationSubmitting] = useState<boolean>(false);

  // Bulk Site Material Inward Modal State
  const [bulkSiteInwardPayments, setBulkSiteInwardPayments] = useState<PaymentLedgerEntry[]>([]);
  const [bulkSiteInwardLabel, setBulkSiteInwardLabel] = useState<string>('');
  const [bulkSiteInwardSiteId, setBulkSiteInwardSiteId] = useState<string>('');
  const [bulkSiteInwardUseOriginalNames, setBulkSiteInwardUseOriginalNames] = useState<boolean>(true);
  const [bulkSiteInwardCustomName, setBulkSiteInwardCustomName] = useState<string>('');
  const [bulkSiteInwardCategory, setBulkSiteInwardCategory] = useState<string>('General Hardware');
  const [bulkSiteInwardSubmitting, setBulkSiteInwardSubmitting] = useState<boolean>(false);

  const handleOpenEditPaymentModal = (p: PaymentLedgerEntry) => {
    setEditingPayment(p);
    setEditAmount(String(p.amount || ''));
    setEditPaidTo(p.paidTo || p.workerName || '');
    setEditCategory(p.category || 'advance');
    setEditMethod(p.paymentMethod || 'gpay');
    setEditDate(p.paymentDate || getTodayDateString());
    setEditNotes(p.notes || '');
    setEditUpiId(p.upiId || '');
  };

  const handleSaveEditPaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPayment) return;

    const amountNum = parseFloat(editAmount);
    if (isNaN(amountNum) || amountNum <= 0) {
      alert('Please enter a valid amount greater than 0.');
      return;
    }

    setEditSubmitting(true);
    try {
      await PaymentLedgerService.updatePayment(editingPayment.id, {
        amount: amountNum,
        paidTo: editPaidTo.trim(),
        workerName: editingPayment.workerId ? editPaidTo.trim() : (editingPayment.workerName || editPaidTo.trim()),
        category: editCategory,
        paymentMethod: editMethod,
        paymentDate: editDate,
        notes: editNotes.trim(),
        upiId: editUpiId.trim(),
        isEditedByContractor: true,
      });

      setEditingPayment(null);
      await loadData();
    } catch (err) {
      console.error('Error updating payment entry:', err);
      alert('Failed to update payment. Please try again.');
    } finally {
      setEditSubmitting(false);
    }
  };


  const getDateRangeForPeriod = (
    period: 'all' | 'this_month' | 'last_month' | 'this_week' | 'custom',
    customStart?: string,
    customEnd?: string
  ) => {
    const today = new Date();
    if (period === 'this_month') {
      const start = new Date(today.getFullYear(), today.getMonth(), 1);
      const end = new Date(today.getFullYear(), today.getMonth() + 1, 0);
      const formatLocal = (d: Date) => {
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
      };
      return {
        startDate: formatLocal(start),
        endDate: formatLocal(end),
      };
    }
    if (period === 'last_month') {
      const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const end = new Date(today.getFullYear(), today.getMonth(), 0);
      const formatLocal = (d: Date) => {
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
      };
      return {
        startDate: formatLocal(start),
        endDate: formatLocal(end),
      };
    }
    if (period === 'this_week') {
      const end = new Date(today);
      const start = new Date(today);
      start.setDate(today.getDate() - 6);
      const formatLocal = (d: Date) => {
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
      };
      return {
        startDate: formatLocal(start),
        endDate: formatLocal(end),
      };
    }
    if (period === 'custom') {
      return {
        startDate: customStart || undefined,
        endDate: customEnd || undefined,
      };
    }
    return undefined;
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const dateRange = getDateRangeForPeriod(periodFilter, customStartDate, customEndDate);
      const [khataRes, paymentList, workerList, siteList, materialInwardList] = await Promise.all([
        PaymentLedgerService.getAllWorkersKhataSummary(dailyRate, dateRange),
        PaymentLedgerService.getPayments(),
        WorkersService.getWorkers(),
        SitesService.getSites(),
        SiteMaterialsService.getMaterialInwards(),
      ]);

      setSummaries(khataRes.summaries);
      setTotalAdvances(khataRes.totalAdvancesPaidAll);
      setTotalHajri(khataRes.totalHajriAll);
      setPayments(paymentList);
      setWorkers(workerList);
      setSites(siteList);
      setMaterialInwards(materialInwardList);
      setSelectedWorkerPaymentIds([]);
      setSelectedVendorKeys([]);
      setSelectedLedgerPaymentIds([]);
    } catch (err) {
      console.error('Failed to load Khata & payments data:', err);
    } finally {
      setLoading(false);
    }
  }, [dailyRate, periodFilter, customStartDate, customEndDate]);

  const handleExportCsv = () => {
    const headers = [
      'Worker Name',
      'Worker Type',
      'Worker Code',
      'Phone',
      'Hajri Days',
      'Daily Rate (INR)',
      'Gross Wages (INR)',
      'Advances Paid (INR)',
      'Wages Paid (INR)',
      'Net Payable Balance (INR)',
      'Settlement Status',
    ];
    const rows = summaries.map((s) => {
      const isTemp = s.workerId.startsWith('temp_');
      const status =
        s.netPayableBalance > 0
          ? 'PAYMENT DUE'
          : s.netPayableBalance === 0
            ? 'SETTLED'
            : 'EXCESS ADVANCE';
      return [
        `"${s.workerName.replace(/"/g, '""')}"`,
        `"${isTemp ? 'Daily / Temp Worker' : 'Enrolled Karigar'}"`,
        `"${s.workerCode || ''}"`,
        `"${s.phone || ''}"`,
        s.totalHajriEarned,
        s.dailyRate,
        s.totalEarnedAmount,
        s.totalAdvancesPaid,
        s.totalWagesPaid,
        s.netPayableBalance,
        `"${status}"`,
      ].join(',');
    });

    const periodLabel =
      periodFilter === 'this_month'
        ? 'This_Month'
        : periodFilter === 'last_month'
          ? 'Last_Month'
          : periodFilter === 'this_week'
            ? 'This_Week'
            : 'All_Time';

    const csvContent = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Contractor_Hajri_Salary_Sheet_${periodLabel}_${getTodayDateString()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleOpenPaymentModal = (workerId?: string, isVendor = false) => {
    if (isVendor) {
      setRecipientType('vendor');
      setFormCategory('vendor');
      setFormPaidTo('');
      setSelectedWorkerId('');
    } else {
      setRecipientType('worker');
      setFormCategory('advance');
      if (workerId) {
        setSelectedWorkerId(workerId);
        const w = workers.find((x) => x.id === workerId);
        const s = summaries.find((x) => x.workerId === workerId);
        setFormPaidTo(w?.name || s?.workerName.replace(' (Daily/Temp)', '') || '');
      } else {
        setSelectedWorkerId(workers[0]?.id || '');
        setFormPaidTo(workers[0]?.name || '');
      }
    }

    setFormSiteId(sites[0]?.id ?? '');
    setFormAmount('');
    setFormMethod('gpay');
    setFormDate(getTodayDateString());
    setFormNotes('');
    setFormUpiId('');
    setFormReceiptUrl('');
    setModalSuccess(null);
    setModalError(null);
    setShowModal(true);
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountNum = parseFloat(formAmount);
    if (isNaN(amountNum) || amountNum <= 0) {
      setModalError('Please enter a valid amount greater than 0.');
      return;
    }

    let finalName = formPaidTo.trim();
    let linkedWorkerId = '';
    let linkedWorkerCode = '';

    if (recipientType === 'worker') {
      const selectedWorker = workers.find((w) => w.id === selectedWorkerId);
      if (!selectedWorker) {
        setModalError('Please select a registered worker.');
        return;
      }
      finalName = selectedWorker.name;
      linkedWorkerId = selectedWorker.id;
      linkedWorkerCode = selectedWorker.workerCode || '';
    } else {
      if (!finalName) {
        setModalError('Please enter Vendor / Payee Name.');
        return;
      }
    }

    const selectedSite = sites.find((s) => s.id === formSiteId);

    setSubmitting(true);
    setModalError(null);
    try {
      await PaymentLedgerService.recordPayment({
        paidTo: finalName,
        workerId: linkedWorkerId,
        workerName: linkedWorkerId ? finalName : '',
        workerCode: linkedWorkerCode,
        siteId: selectedSite?.id,
        siteName: selectedSite?.name,
        amount: amountNum,
        category: formCategory,
        paymentMethod: formMethod,
        upiId: formUpiId,
        paymentDate: formDate,
        notes: formNotes,
        receiptPhotoUrl: formReceiptUrl,
        recordedBy: 'admin_dashboard',
      });

      setModalSuccess(`₹${amountNum.toLocaleString('en-IN')} recorded for ${finalName}!`);
      setTimeout(() => {
        setShowModal(false);
        loadData();
      }, 1000);
    } catch (err) {
      console.error('Save payment error:', err);
      setModalError('Failed to record payment. Check network/firestore.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeletePayment = async (id: string) => {
    if (!confirm('Are you sure you want to delete this payment record?')) return;
    try {
      await PaymentLedgerService.deletePayment(id);
      loadData();
    } catch (err) {
      console.error('Delete payment error:', err);
    }
  };

  const handleDeleteVendor = async (vendor: VendorSummary) => {
    const count = vendor.payments.length;
    if (!confirm(`Are you sure you want to delete all ${count} payment record(s) for vendor "${vendor.vendorName}"? They will be moved to the Recycle Bin.`)) return;
    try {
      for (const p of vendor.payments) {
        await PaymentLedgerService.deletePayment(p.id);
      }
      await loadData();
    } catch (err) {
      console.error('Delete vendor payments error:', err);
      alert('Failed to delete vendor payment records.');
    }
  };

  const getWorkerForEntry = (identifier?: { id?: string; code?: string; name?: string }): Worker | null => {
    if (!identifier) return null;
    if (identifier.id) {
      const byId = workers.find((w) => w.id === identifier.id);
      if (byId) return byId;
    }
    if (identifier.code) {
      const byCode = workers.find((w) => w.workerCode?.toLowerCase() === identifier.code?.toLowerCase());
      if (byCode) return byCode;
    }
    if (identifier.name) {
      const cleanName = identifier.name.replace(/\s*\(Daily\/Temp\)/i, '').trim().toLowerCase();
      const byName = workers.find((w) => w.name.trim().toLowerCase() === cleanName);
      if (byName) return byName;
    }
    return null;
  };

  const handleOpenMigration = (payment: PaymentLedgerEntry, targetType?: 'worker' | 'vendor') => {
    setMigrationPayment(payment);
    const target =
      targetType ||
      (payment.category === 'advance' || payment.category === 'kharcha' || payment.category === 'travelling' || payment.category === 'wage'
        ? 'vendor'
        : 'worker');

    setMigrationTargetType(target);
    const currentName = (payment.paidTo || payment.workerName || '').replace(' (Daily/Temp)', '').trim();
    setMigrationCustomName(currentName);
    setMigrationVendorCategory('vendor');

    // Auto-match if worker exists
    const matched = workers.find(
      (w) =>
        w.name.toLowerCase() === currentName.toLowerCase() ||
        (payment.workerId && w.id === payment.workerId)
    );

    if (matched) {
      setMigrationWorkerMode('registered');
      setMigrationSelectedWorkerId(matched.id);
    } else {
      setMigrationWorkerMode('registered');
      setMigrationSelectedWorkerId(workers[0]?.id || '');
    }
  };

  const handleConfirmMigration = async () => {
    if (!migrationPayment) return;
    setMigrationSubmitting(true);
    try {
      if (migrationTargetType === 'worker') {
        if (migrationWorkerMode === 'registered') {
          const selectedWorker = workers.find((w) => w.id === migrationSelectedWorkerId);
          await PaymentLedgerService.updatePaymentCategory(migrationPayment.id, {
            category: 'advance',
            workerId: selectedWorker?.id || '',
            workerName: selectedWorker?.name || migrationCustomName,
            workerCode: selectedWorker?.workerCode || '',
            paidTo: selectedWorker?.name || migrationCustomName,
          });
        } else {
          // Keep as temporary/daily worker advance
          await PaymentLedgerService.updatePaymentCategory(migrationPayment.id, {
            category: 'advance',
            workerId: '',
            workerName: migrationCustomName.trim(),
            workerCode: '',
            paidTo: migrationCustomName.trim(),
          });
        }
      } else {
        // Migrate to Vendor
        await PaymentLedgerService.updatePaymentCategory(migrationPayment.id, {
          category: migrationVendorCategory,
          workerId: '',
          workerName: '',
          workerCode: '',
          paidTo: migrationCustomName.trim(),
        });
      }
      setMigrationPayment(null);
      await loadData();
    } catch (err) {
      console.error('Migration error:', err);
    } finally {
      setMigrationSubmitting(false);
    }
  };

  // Open Site Material Inward Modal
  const handleOpenSiteInwardModal = (v: VendorSummary, p?: PaymentLedgerEntry) => {
    const targetPayment = p || v.payments[0];
    setSiteInwardVendor(v);
    setSiteInwardPayment(targetPayment || null);

    // Look for existing inward link
    const existingInward = targetPayment
      ? materialInwards.find(
        (m) =>
          m.paymentLedgerId === targetPayment.id ||
          (targetPayment.materialInwardId && m.id === targetPayment.materialInwardId)
      )
      : null;

    const initialSiteId = existingInward?.siteId || targetPayment?.siteId || sites[0]?.id || '';
    setSiteInwardSelectedSiteId(initialSiteId);

    const initialItemName =
      existingInward?.materialName ||
      targetPayment?.notes?.replace(/^Material Inward:\s*/i, '') ||
      v.vendorName ||
      'Material Delivery';
    setSiteInwardItemName(initialItemName);
    setSiteInwardCategory(existingInward?.category || 'General Hardware');
    setSiteInwardApplyToAllBills(v.payments.length > 1);
  };

  // Current Site Name for Modal
  const siteInwardCurrentSiteName = useMemo(() => {
    if (!siteInwardVendor) return null;
    const targetPayment = siteInwardPayment || siteInwardVendor.payments[0];
    if (!targetPayment) return null;
    const inw = materialInwards.find(
      (m) =>
        m.paymentLedgerId === targetPayment.id ||
        (targetPayment.materialInwardId && m.id === targetPayment.materialInwardId)
    );
    if (inw?.siteName) return inw.siteName;
    if (targetPayment.siteName) return targetPayment.siteName;
    if (targetPayment.siteId) {
      const s = sites.find((x) => x.id === targetPayment.siteId);
      if (s) return s.name;
    }
    return null;
  }, [siteInwardVendor, siteInwardPayment, materialInwards, sites]);

  // Confirm Inward to Site / Change Site
  const handleConfirmSiteInward = async () => {
    if (!siteInwardVendor || !siteInwardSelectedSiteId) {
      alert('Please select a construction site from the dropdown.');
      return;
    }

    const selectedSite = sites.find((s) => s.id === siteInwardSelectedSiteId);
    if (!selectedSite) {
      alert('Selected site could not be found.');
      return;
    }

    const targetPayments = siteInwardApplyToAllBills
      ? siteInwardVendor.payments
      : siteInwardPayment
        ? [siteInwardPayment]
        : siteInwardVendor.payments.slice(0, 1);

    setSiteInwardSubmitting(true);
    try {
      for (const p of targetPayments) {
        const existingInward = materialInwards.find(
          (m) =>
            m.paymentLedgerId === p.id ||
            (p.materialInwardId && m.id === p.materialInwardId)
        );

        if (existingInward) {
          await SiteMaterialsService.updateMaterialInward(existingInward.id, {
            siteId: selectedSite.id,
            siteName: selectedSite.name,
            materialName: siteInwardItemName.trim() || existingInward.materialName,
            category: siteInwardCategory.trim() || existingInward.category,
            vendorName: siteInwardVendor.vendorName.trim(),
            amount: p.amount,
            date: p.paymentDate || existingInward.date,
          });

          await PaymentLedgerService.updatePayment(p.id, {
            siteId: selectedSite.id,
            siteName: selectedSite.name,
            isMaterialInward: true,
            materialInwardId: existingInward.id,
          });
        } else {
          const newInwardId = await SiteMaterialsService.recordMaterialInward({
            siteId: selectedSite.id,
            siteName: selectedSite.name,
            date: p.paymentDate || getTodayDateString(),
            materialName: siteInwardItemName.trim() || p.notes || siteInwardVendor.vendorName || 'Material Delivery',
            category: siteInwardCategory.trim() || 'General Hardware',
            quantity: '1 Lot',
            amount: p.amount,
            vendorName: siteInwardVendor.vendorName.trim() || p.paidTo || 'Supplier',
            paymentStatus: 'paid',
            notes: `Auto-linked from Vendor Ledger (Payment ID: ${p.id})${p.notes ? ` - ${p.notes}` : ''}`,
            receiptPhotoUrl: p.receiptPhotoUrl || '',
            paymentLedgerId: p.id,
            syncToLedger: false,
          });

          await PaymentLedgerService.updatePayment(p.id, {
            siteId: selectedSite.id,
            siteName: selectedSite.name,
            isMaterialInward: true,
            materialInwardId: newInwardId,
          });
        }
      }

      setSiteInwardVendor(null);
      setSiteInwardPayment(null);
      await loadData();
    } catch (err: any) {
      console.error('Error linking material inward to site:', err);
      alert(`Failed to save material inward: ${err?.message || 'Server error'}`);
    } finally {
      setSiteInwardSubmitting(false);
    }
  };

  // Unlink from Site
  const handleUnlinkSiteInward = async () => {
    if (!siteInwardVendor) return;
    if (!confirm(`Are you sure you want to remove site material inward allocation for ${siteInwardVendor.vendorName}?`)) {
      return;
    }

    const targetPayments = siteInwardApplyToAllBills
      ? siteInwardVendor.payments
      : siteInwardPayment
        ? [siteInwardPayment]
        : siteInwardVendor.payments.slice(0, 1);

    setSiteInwardSubmitting(true);
    try {
      for (const p of targetPayments) {
        const existingInward = materialInwards.find(
          (m) =>
            m.paymentLedgerId === p.id ||
            (p.materialInwardId && m.id === p.materialInwardId)
        );

        if (existingInward) {
          await SiteMaterialsService.deleteMaterialInward(existingInward.id);
        }

        await PaymentLedgerService.updatePayment(p.id, {
          siteId: '',
          siteName: '',
          isMaterialInward: false,
          materialInwardId: '',
        });
      }

      setSiteInwardVendor(null);
      setSiteInwardPayment(null);
      await loadData();
    } catch (err: any) {
      console.error('Error unlinking site material inward:', err);
      alert(`Failed to unlink: ${err?.message || 'Server error'}`);
    } finally {
      setSiteInwardSubmitting(false);
    }
  };

  // Multi-select helpers
  const toggleWorkerPaymentSelection = (id: string) => {
    setSelectedWorkerPaymentIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleVendorKeySelection = (key: string) => {
    setSelectedVendorKeys((prev) =>
      prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key]
    );
  };

  const toggleLedgerPaymentSelection = (id: string) => {
    setSelectedLedgerPaymentIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  // Open Bulk Migration Modal
  const handleOpenBulkMigration = (targetPayments: PaymentLedgerEntry[], targetType: 'worker' | 'vendor') => {
    if (targetPayments.length === 0) return;
    setBulkMigrationPayments(targetPayments);
    setBulkMigrationTargetType(targetType);
    setBulkMigrationWorkerMode('preserve');
    setBulkMigrationSelectedWorkerId(workers[0]?.id || '');
    setBulkMigrationCustomName('');
    setBulkMigrationKeepNames(true);
    setBulkMigrationVendorCategory('vendor');
  };

  // Execute Bulk Migration (Move to Worker / Move to Vendor)
  const handleConfirmBulkMigration = async () => {
    if (bulkMigrationPayments.length === 0) return;
    setBulkMigrationSubmitting(true);
    try {
      for (const p of bulkMigrationPayments) {
        if (bulkMigrationTargetType === 'worker') {
          if (bulkMigrationWorkerMode === 'preserve') {
            const rawName = (p.paidTo || p.workerName || '').replace(/\s*\(Daily\/Temp\)/i, '').trim();
            const matched = getWorkerForEntry({ id: p.workerId, code: p.workerCode, name: rawName });
            await PaymentLedgerService.updatePaymentCategory(p.id, {
              category: 'advance',
              workerId: matched?.id || '',
              workerName: matched?.name || rawName || 'Worker',
              workerCode: matched?.workerCode || '',
              paidTo: matched?.name || rawName || 'Worker',
            });
          } else if (bulkMigrationWorkerMode === 'registered') {
            const selectedWorker = workers.find((w) => w.id === bulkMigrationSelectedWorkerId);
            await PaymentLedgerService.updatePaymentCategory(p.id, {
              category: 'advance',
              workerId: selectedWorker?.id || '',
              workerName: selectedWorker?.name || bulkMigrationCustomName.trim(),
              workerCode: selectedWorker?.workerCode || '',
              paidTo: selectedWorker?.name || bulkMigrationCustomName.trim(),
            });
          } else {
            await PaymentLedgerService.updatePaymentCategory(p.id, {
              category: 'advance',
              workerId: '',
              workerName: bulkMigrationCustomName.trim(),
              workerCode: '',
              paidTo: bulkMigrationCustomName.trim(),
            });
          }
        } else {
          const fallbackName = (p.paidTo || p.workerName || 'Vendor / Expense')
            .replace(/\s*\(Daily\/Temp\)/i, '')
            .trim();
          const finalVendorName = bulkMigrationKeepNames
            ? fallbackName || 'Vendor / Expense'
            : bulkMigrationCustomName.trim();

          await PaymentLedgerService.updatePaymentCategory(p.id, {
            category: bulkMigrationVendorCategory,
            workerId: '',
            workerName: '',
            workerCode: '',
            paidTo: finalVendorName,
          });
        }
      }

      setBulkMigrationPayments([]);
      await loadData();
    } catch (err: any) {
      console.error('Bulk migration error:', err);
      alert(`Failed to migrate selected entries: ${err?.message || 'Server error'}`);
    } finally {
      setBulkMigrationSubmitting(false);
    }
  };

  // Open Bulk Site Material Inward Modal
  const handleOpenBulkSiteInward = (targetPayments: PaymentLedgerEntry[], label: string) => {
    if (targetPayments.length === 0) return;
    setBulkSiteInwardPayments(targetPayments);
    setBulkSiteInwardLabel(label);
    setBulkSiteInwardSiteId(sites[0]?.id || '');
    setBulkSiteInwardUseOriginalNames(true);
    setBulkSiteInwardCustomName('');
    setBulkSiteInwardCategory('General Hardware');
  };

  // Execute Bulk Inward to Site
  const handleConfirmBulkSiteInward = async () => {
    if (bulkSiteInwardPayments.length === 0 || !bulkSiteInwardSiteId) {
      alert('Please select a construction site from the dropdown.');
      return;
    }

    const selectedSite = sites.find((s) => s.id === bulkSiteInwardSiteId);
    if (!selectedSite) {
      alert('Selected site could not be found.');
      return;
    }

    setBulkSiteInwardSubmitting(true);
    try {
      for (const p of bulkSiteInwardPayments) {
        const vendorDisplay = (p.paidTo || p.workerName || 'Supplier').trim();
        const existingInward = materialInwards.find(
          (m) =>
            m.paymentLedgerId === p.id ||
            (p.materialInwardId && m.id === p.materialInwardId)
        );

        const resolvedMaterialName = bulkSiteInwardUseOriginalNames
          ? p.notes?.replace(/^Material Inward:\s*/i, '').trim() || vendorDisplay || 'Material Delivery'
          : bulkSiteInwardCustomName.trim() || vendorDisplay || 'Material Delivery';

        if (existingInward) {
          await SiteMaterialsService.updateMaterialInward(existingInward.id, {
            siteId: selectedSite.id,
            siteName: selectedSite.name,
            materialName: resolvedMaterialName || existingInward.materialName,
            category: bulkSiteInwardCategory.trim() || existingInward.category,
            vendorName: vendorDisplay,
            amount: p.amount,
            date: p.paymentDate || existingInward.date,
          });

          await PaymentLedgerService.updatePayment(p.id, {
            siteId: selectedSite.id,
            siteName: selectedSite.name,
            isMaterialInward: true,
            materialInwardId: existingInward.id,
          });
        } else {
          const newInwardId = await SiteMaterialsService.recordMaterialInward({
            siteId: selectedSite.id,
            siteName: selectedSite.name,
            date: p.paymentDate || getTodayDateString(),
            materialName: resolvedMaterialName,
            category: bulkSiteInwardCategory.trim() || 'General Hardware',
            quantity: '1 Lot',
            amount: p.amount,
            vendorName: vendorDisplay,
            paymentStatus: 'paid',
            notes: `Auto-linked via Bulk Inward (Payment ID: ${p.id})${p.notes ? ` - ${p.notes}` : ''}`,
            receiptPhotoUrl: p.receiptPhotoUrl || '',
            paymentLedgerId: p.id,
            syncToLedger: false,
          });

          await PaymentLedgerService.updatePayment(p.id, {
            siteId: selectedSite.id,
            siteName: selectedSite.name,
            isMaterialInward: true,
            materialInwardId: newInwardId,
          });
        }
      }

      setBulkSiteInwardPayments([]);
      await loadData();
    } catch (err: any) {
      console.error('Error bulk linking material inward to site:', err);
      alert(`Failed to bulk inward to site: ${err?.message || 'Server error'}`);
    } finally {
      setBulkSiteInwardSubmitting(false);
    }
  };

  // Bulk Unlink from Site
  const handleBulkUnlinkSiteInward = async () => {
    const linkedPayments = bulkSiteInwardPayments.filter(
      (p) =>
        p.isMaterialInward ||
        Boolean(p.siteId) ||
        Boolean(p.materialInwardId) ||
        materialInwards.some((m) => m.paymentLedgerId === p.id)
    );
    if (linkedPayments.length === 0) return;
    if (!confirm(`Remove site material inward allocation for ${linkedPayments.length} selected payment(s)?`)) {
      return;
    }

    setBulkSiteInwardSubmitting(true);
    try {
      for (const p of linkedPayments) {
        const existingInward = materialInwards.find(
          (m) =>
            m.paymentLedgerId === p.id ||
            (p.materialInwardId && m.id === p.materialInwardId)
        );
        if (existingInward) {
          await SiteMaterialsService.deleteMaterialInward(existingInward.id);
        }
        await PaymentLedgerService.updatePayment(p.id, {
          siteId: '',
          siteName: '',
          isMaterialInward: false,
          materialInwardId: '',
        });
      }

      setBulkSiteInwardPayments([]);
      await loadData();
    } catch (err: any) {
      console.error('Error bulk unlinking site material inward:', err);
      alert(`Failed to unlink selected entries: ${err?.message || 'Server error'}`);
    } finally {
      setBulkSiteInwardSubmitting(false);
    }
  };

  const handleScreenshotUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setOcrAnalyzing(true);
    setOcrResult(null);
    setOcrAmount('');
    setOcrPaidToName('');
    setOcrSaveSuccess(null);

    try {
      let payloadBase64 = '';
      let isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

      if (isPdf) {
        payloadBase64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
      } else {
        payloadBase64 = await compressImageClient(file, 1280, 0.85);
      }

      setOcrImagePreview(payloadBase64);

      // Perform OCR / Multimodal AI extraction (Supports both Images & PDF receipts)
      const extracted = await PaymentOcrService.extractPaymentFromBase64(
        payloadBase64,
        isPdf ? 'application/pdf' : 'image/jpeg'
      );
      setOcrResult(extracted);
      setOcrAmount(extracted.amount ? String(extracted.amount) : '');
      const rawName = extracted.receiverName || '';
      setOcrPaidToName(rawName);

      // Automatically determine if payee is a registered worker or external vendor
      const matched = workers.find((w) => {
        const nameLower = w.name.toLowerCase();
        const targetLower = rawName.toLowerCase();
        return targetLower && (nameLower === targetLower || nameLower.includes(targetLower) || targetLower.includes(nameLower));
      });

      if (matched) {
        setOcrCategory('advance');
      } else {
        setOcrCategory('vendor');
      }
    } catch (err) {
      console.error('Screenshot / PDF OCR error:', err);
    } finally {
      setOcrAnalyzing(false);
    }
  };

  const handleSaveOcrEntry = async () => {
    const amountNum = parseFloat(ocrAmount) || ocrResult?.amount || 0;
    const targetName = ocrPaidToName.trim();
    if (!ocrResult || amountNum <= 0 || !targetName) return;

    // Check if worker match
    const matchedWorker = workers.find((w) => {
      const nameLower = w.name.toLowerCase();
      const targetLower = targetName.toLowerCase();
      return targetLower && (nameLower === targetLower || nameLower.includes(targetLower) || targetLower.includes(nameLower));
    });

    const isWorkerAdvance = ocrCategory === 'advance' && Boolean(matchedWorker);
    const resolvedWorkerId = isWorkerAdvance && matchedWorker ? matchedWorker.id : '';
    const resolvedWorkerName = isWorkerAdvance && matchedWorker ? matchedWorker.name : '';
    const resolvedWorkerCode = isWorkerAdvance && matchedWorker ? matchedWorker.workerCode : '';

    setSubmitting(true);
    try {
      await PaymentLedgerService.recordPayment({
        paidTo: targetName,
        workerId: resolvedWorkerId,
        workerName: resolvedWorkerName,
        workerCode: resolvedWorkerCode,
        amount: amountNum,
        category: ocrCategory,
        paymentMethod: ocrResult.paymentMethod || 'gpay',
        upiId: ocrResult.upiId || undefined,
        paymentDate: getTodayDateString(),
        paymentTime: ocrResult.timestampStr || undefined,
        receiptPhotoUrl: ocrImagePreview || undefined,
        notes: `AI OCR parsed from payment receipt`,
        recordedBy: 'ai_screenshot_ocr',
        rawOcrText: ocrResult.rawText,
      });

      setOcrSaveSuccess(`Payment of ₹${amountNum.toLocaleString('en-IN')} paid to ${targetName} recorded successfully!`);
      setTimeout(() => {
        loadData();
      }, 1200);
    } catch (err) {
      console.error('Error saving OCR payment:', err);
    } finally {
      setSubmitting(false);
    }
  };

  // 1. Registered Karigars (Face Attendance & Hajri Wages Calculation - Sorted by Worker ID)
  const registeredSummaries = summaries.filter((s) => !s.workerId.startsWith('temp_')).sort(compareWorkerCodes);
  const filteredAttendanceSummaries = registeredSummaries.filter((s) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      s.workerName.toLowerCase().includes(q) ||
      (s.phone && s.phone.includes(q)) ||
      (s.workerCode && s.workerCode.toLowerCase().includes(q))
    );
  }).sort(compareWorkerCodes);

  // 2. Worker Payments Done (All advance, travelling, and wage payments processed for workers via WhatsApp/OCR/Manual)
  const workerPayments = sortPaymentsLatestFirst(
    payments.filter(
      (p) => p.category === 'advance' || p.category === 'kharcha' || p.category === 'travelling' || p.category === 'wage'
    )
  );
  const totalWorkerPaymentsDone = workerPayments.reduce((sum, p) => sum + p.amount, 0);

  const filteredWorkerPayments = sortPaymentsLatestFirst(
    workerPayments.filter((p) => {
      const q = searchQuery.toLowerCase();
      const name = (p.workerName || p.paidTo || '').toLowerCase();
      const notes = (p.notes || '').toLowerCase();
      const upi = (p.upiId || '').toLowerCase();
      return !searchQuery || name.includes(q) || notes.includes(q) || upi.includes(q);
    })
  );

  // 3. Vendor Summaries (Grouped by Vendor/Supplier Name - STRICTLY non-labour & non-inflow categories)
  const vendorPayments = sortPaymentsLatestFirst(
    payments.filter(
      (p) =>
        !isClientMilestoneReceipt(p) &&
        (p.category === 'vendor' ||
          p.category === 'material' ||
          p.category === 'equipment' ||
          p.category === 'other')
    )
  );
  const totalVendorExpense = vendorPayments.reduce((sum, p) => sum + p.amount, 0);

  const GENERIC_CAT_WORDS = new Set([
    'transport', 'material', 'thekedar', 'contractor', 'subcontractor', 'vendor',
    'expense', 'service', 'general', 'hardware', 'cement', 'tempo', 'truck', 'dumper', 'driver'
  ]);

  const vendorMap = new Map<string, VendorSummary>();
  vendorPayments.forEach((p) => {
    let vName = (p.paidTo || '').trim();
    const lower = vName.toLowerCase();

    if (!vName || GENERIC_CAT_WORDS.has(lower) || lower === 'vendor / payee' || lower === 'vendor / expense') {
      if (p.notes && p.notes.includes('A/C:')) {
        const acMatch = p.notes.match(/A\/C:\s*([^|()]+)/i);
        if (acMatch && acMatch[1]?.trim() && !GENERIC_CAT_WORDS.has(acMatch[1].trim().toLowerCase())) {
          vName = acMatch[1].trim();
        }
      }
    }
    vName = vName || 'Vendor / Expense';

    const text = [vName, p.notes || '', p.rawOcrText || ''].join(' ').toLowerCase();
    let cat = 'material';
    if (/\b(thekedar|contractor|subcontractor|fabricator|plumber|carpenter|mason|mistri|pop|civil)\b/i.test(text)) {
      cat = 'thekedar';
    } else if (/\b(transport|tempo|truck|dumper|driver|diesel|petrol|vehicle|bhada|freight|auto|trolley|tractor|gaadi)\b/i.test(text) || /\bcaption:\s*(t|transport)\b/i.test(text)) {
      cat = 'transport';
    } else if (/\b(service|rent|repair|maintenance|electricity|generator|chai|khana)\b/i.test(text)) {
      cat = 'service';
    }

    const groupKey = `${vName.toUpperCase()}::${cat}`;

    if (!vendorMap.has(groupKey)) {
      vendorMap.set(groupKey, {
        vendorName: vName,
        totalPaid: 0,
        billsCount: 0,
        latestDate: p.paymentDate,
        category: cat,
        payments: [],
      });
    }
    const item = vendorMap.get(groupKey)!;
    item.totalPaid += p.amount;
    item.billsCount += 1;
    item.payments.push(p);
  });

  const vendorList = Array.from(vendorMap.values())
    .map((v) => ({
      ...v,
      payments: sortPaymentsLatestFirst(v.payments),
    }))
    .filter((v) => {
      if (!searchQuery) return true;
      return v.vendorName.toLowerCase().includes(searchQuery.toLowerCase());
    });

  // 4. All Payments (Chronological timeline)
  const filteredPayments = sortPaymentsLatestFirst(
    payments.filter((p) => {
      const target = (p.paidTo || p.workerName || '').toLowerCase();
      const notes = (p.notes || '').toLowerCase();
      const upi = (p.upiId || '').toLowerCase();
      const q = searchQuery.toLowerCase();
      const matchesSearch = !searchQuery || target.includes(q) || notes.includes(q) || upi.includes(q);
      const matchesCat =
        categoryFilter === 'all'
          ? true
          : categoryFilter === 'client_receipt'
            ? isClientMilestoneReceipt(p)
            : p.category === categoryFilter && !isClientMilestoneReceipt(p);
      return matchesSearch && matchesCat;
    })
  );

  const totalCalculatedWages = summaries.reduce((sum, s) => sum + s.totalEarnedAmount, 0);
  const totalNetBalance = totalCalculatedWages - totalAdvances;

  const activeKhataPeriodLabel =
    periodFilter === 'all'
      ? 'All Time'
      : periodFilter === 'this_month'
        ? 'This Month'
        : periodFilter === 'last_month'
          ? 'Last Month'
          : periodFilter === 'this_week'
            ? 'This Week (7 Days)'
            : `${customStartDate || 'Start'} to ${customEndDate || getTodayDateString()}`;

  const handleExportKhataPdf = (
    mode: 'download' | 'print',
    overrideType?: 'attendance' | 'worker_payments' | 'consolidated' | 'vendors' | 'ledger'
  ) => {
    const targetType =
      overrideType ||
      (activeTab === 'ocr' || activeTab === 'site_budget' ? 'ledger' : activeTab);

    generateKhataLedgerPdf({
      reportType: targetType,
      periodLabel: activeKhataPeriodLabel,
      searchQuery,
      attendanceSummaries: filteredAttendanceSummaries,
      consolidatedSummaries: summaries,
      workerPayments: filteredWorkerPayments,
      vendorSummaries: vendorList,
      ledgerPayments: filteredPayments,
      totals: {
        workerAdvancesPaid: totalAdvances,
        vendorMaterialPaid: totalVendorExpense,
        totalHajriWages: totalCalculatedWages,
        totalHajriDays: totalHajri,
        netLabourBalance: totalNetBalance,
      },
      mode,
    });
  };

  // Helper to render Main Payee Name in bold with Grey Subtext for AI extracted A/C beneficiary
  const renderPayeeCell = (p: PaymentLedgerEntry, isVendor: boolean = false) => {
    const mainName = isVendor ? (p.paidTo || 'Vendor / Expense') : (p.workerName || p.paidTo || 'Worker');
    let beneficiary = '';

    if (p.paidTo && p.workerName && p.paidTo.toLowerCase() !== p.workerName.toLowerCase()) {
      beneficiary = p.paidTo;
    } else if (p.notes && p.notes.includes('A/C:')) {
      const acMatch = p.notes.match(/A\/C:\s*([^|()]+)/i);
      if (acMatch && acMatch[1]) beneficiary = acMatch[1].trim();
    }

    const matchedWorker = !isVendor
      ? getWorkerForEntry({ id: p.workerId, code: p.workerCode, name: p.workerName || p.paidTo })
      : null;

    return (
      <div>
        <div className="font-bold text-slate-900 uppercase flex items-center gap-1.5">
          {matchedWorker ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSelectedDossierWorker(matchedWorker);
              }}
              className="hover:text-blue-600 hover:underline flex items-center gap-1 text-left transition-colors group cursor-pointer"
              title="Click to view full worker profile dossier"
            >
              <span>{mainName}</span>
              <ExternalLink className="w-3 h-3 text-slate-400 group-hover:text-blue-600 shrink-0" />
            </button>
          ) : (
            <span>{mainName}</span>
          )}
        </div>
        <div className="flex flex-col text-[10px] text-slate-400 mt-0.5">
          {beneficiary && beneficiary.toLowerCase() !== mainName.toLowerCase() && (
            <span className="text-slate-600 font-medium">
              A/C: {beneficiary}
            </span>
          )}
          <span className="font-mono text-slate-400">
            {p.upiId || p.workerPhone || p.paymentMethod?.toUpperCase() || 'Direct'}
          </span>
          {(p.siteName || p.isMaterialInward) && (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 mt-0.5">
              <Package className="w-2.5 h-2.5 text-emerald-600" />
              <span>Inward: {p.siteName || 'Linked to Site'}</span>
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
      <div className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-8 space-y-6">
        {/* 1. Header Banner */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-[#e3e8ee] pb-4">
            <div>
                <h1 className="text-2xl font-semibold text-[#1a1f36] tracking-tight">Khata &amp; Financial Ledger</h1>
                <p className="text-[13px] text-[#4f566b] mt-0.5">
                  Separated labour wages &amp; worker advances from material suppliers, vendors, and site expenses.
                </p>
            </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => setShowRecycleBin(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white hover:bg-[#f7f9fc] text-[#3c4257] border border-[#d8dee4] text-[12.5px] font-medium transition-colors"
                  title="View & Restore Deleted Items"
                >
                  <Trash2 className="w-3.5 h-3.5 text-[#697386]" />
                  <span>Recycle Bin</span>
                </button>

                <button
                  onClick={loadData}
                  disabled={loading}
                  className="p-1.5 rounded-md bg-white border border-[#d8dee4] text-[#697386] hover:text-[#1a1f36] hover:bg-[#f7f9fc] transition-colors"
                  title="Refresh Ledger"
                >
                  <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                </button>

                <button
                  onClick={() => setActiveTab('ocr')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white hover:bg-[#f7f9fc] text-[#3c4257] border border-[#d8dee4] text-[12.5px] font-medium transition-colors"
                >
                  <Upload className="w-3.5 h-3.5 text-[#697386]" />
                  <span>Scan Bill</span>
                </button>

                <button
                  onClick={() => {
                    setRazorpayXWorker(null);
                    setShowRazorpayXModal(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white hover:bg-[#f7f9fc] text-[#635bff] border border-[#d8dee4] text-[12.5px] font-medium transition-colors"
                  title="Instant RazorpayX Batch Payouts for Workers & Supervisors"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>RazorpayX Payout</span>
                </button>

                <button
                  onClick={() => handleOpenPaymentModal()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white text-[12.5px] font-medium transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>Record Payment</span>
                </button>

                {activeTab !== 'site_budget' && activeTab !== 'ocr' && (
                  <button
                    onClick={() => handleExportKhataPdf('print')}
                    disabled={loading}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white border border-[#d8dee4] text-[12.5px] font-medium text-[#3c4257] hover:bg-[#f7f9fc] transition-colors disabled:opacity-50"
                    title="Open clean Excel-style PDF for active Khata tab to print or save (no webpage UI)"
                  >
                    <Printer className="w-3.5 h-3.5 text-[#697386]" />
                    <span>Print PDF</span>
                  </button>
                )}
              </div>
            </div>

              {/* 2. Top Summary Metrics Strip */}
              <div className="border border-[#e3e8ee] rounded-lg bg-white grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#e3e8ee]">
                {/* Metric 1: Total Labour Advances */}
                    <div className="p-4 space-y-1">
                      <div className="flex items-center justify-between text-[12.5px] font-medium text-[#4f566b]">
                        <span>Worker advances paid</span>
                        <span className="text-[11.5px] text-[#697386] tabular-nums">{workerPayments.length} payments</span>
                      </div>
                        <div className="text-2xl font-semibold text-[#1a1f36] tracking-tight tabular-nums">
                          ₹{totalWorkerPaymentsDone.toLocaleString('en-IN')}
                        </div>
                        <p className="text-[12px] text-[#697386]">Disbursed advances</p>
                      </div>

                      {/* Metric 2: Total Vendor & Material Expenses */}
                          <div className="p-4 space-y-1">
                            <div className="flex items-center justify-between text-[12.5px] font-medium text-[#4f566b]">
                              <span>Vendor &amp; material paid</span>
                              <span className="text-[11.5px] text-[#697386] tabular-nums">{vendorList.length} vendors</span>
                            </div>
                              <div className="text-2xl font-semibold text-[#1a1f36] tracking-tight tabular-nums">
                                ₹{totalVendorExpense.toLocaleString('en-IN')}
                              </div>
                              <p className="text-[12px] text-[#697386]">Material, equipment &amp; thekedar</p>
                            </div>

                            {/* Metric 3: Total Labour Wages Earned */}
                                <div className="p-4 space-y-1">
                                  <div className="flex items-center justify-between text-[12.5px] font-medium text-[#4f566b]">
                                    <span>Total Hajri wages earned</span>
                                    <span className="text-[11.5px] text-[#697386] tabular-nums">{totalHajri.toFixed(1)} Hajri</span>
                                  </div>
                                    <div className="text-2xl font-semibold text-[#1a1f36] tracking-tight tabular-nums">
                                      ₹{totalCalculatedWages.toLocaleString('en-IN')}
                                    </div>
                                    <p className="text-[12px] text-[#697386]">Worker specific rates</p>
                                  </div>

                                  {/* Metric 4: Net Labour Balance */}
                                      <div className="p-4 space-y-1">
                                        <div className="flex items-center justify-between text-[12.5px] font-medium text-[#4f566b]">
                                          <span>Net labour balance</span>
                                          <span className="text-[11px] px-1.5 py-0.5 rounded bg-[#f7f9fc] border border-[#e3e8ee] text-[#4f566b]">Auto</span>
                                        </div>
                                          <div className={`text-2xl font-semibold tracking-tight tabular-nums ${totalNetBalance >= 0 ? 'text-[#1a1f36]' : 'text-amber-700'}`}>
                                            ₹{totalNetBalance.toLocaleString('en-IN')}
                                          </div>
                                          <p className="text-[12px] text-[#697386]">
                                            {totalNetBalance >= 0 ? 'Remaining to pay workers' : 'Overpaid / advance excess'}
                                          </p>
                                        </div>
                                      </div>

                                      {/* 3. Navigation Tabs */}
                                        <div className="border-b border-[#e3e8ee]">
                                          <nav className="flex space-x-6 overflow-x-auto" aria-label="Tabs">
                                            <button
                                              onClick={() => setActiveTab('attendance')}
                                              className={`pb-2.5 px-0.5 text-[13px] font-medium border-b-2 flex items-center gap-1.5 transition-colors shrink-0 ${activeTab === 'attendance'
                                                ? 'border-[#635bff] text-[#635bff]'
                                                : 'border-transparent text-[#4f566b] hover:text-[#1a1f36]'
                                                }`}
                                            >
            <Users className="w-3.5 h-3.5" />
            <span>Attendance &amp; Hajri ({filteredAttendanceSummaries.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('worker_payments')}
            className = {`pb-2.5 px-0.5 text-[13px] font-medium border-b-2 flex items-center gap-1.5 transition-colors shrink-0 ${activeTab === 'worker_payments'
                                                    ? 'border-[#635bff] text-[#635bff]'
                                                    : 'border-transparent text-[#4f566b] hover:text-[#1a1f36]'
                                                }`}
                                            >
                                              <Wallet className="w-3.5 h-3.5" />
                                              <span>Workers Payment ({workerPayments.length})</span>
                                            </button>

                                            <button
                                              onClick={() => setActiveTab('consolidated')}
                                              className={`pb-2.5 px-0.5 text-[13px] font-medium border-b-2 flex items-center gap-1.5 transition-colors shrink-0 ${activeTab === 'consolidated'
                                                ? 'border-[#635bff] text-[#635bff]'
                                                : 'border-transparent text-[#4f566b] hover:text-[#1a1f36]'
                                                }`}
                                            >
            <CalendarRange className="w-3.5 h-3.5" />
            <span>Consolidated Hajri &amp; Payout ({summaries.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('vendors')}
            className = {`pb-2.5 px-0.5 text-[13px] font-medium border-b-2 flex items-center gap-1.5 transition-colors shrink-0 ${activeTab === 'vendors'
                                                    ? 'border-[#635bff] text-[#635bff]'
                                                    : 'border-transparent text-[#4f566b] hover:text-[#1a1f36]'
                                                }`}
                                            >
                                              <Building2 className="w-3.5 h-3.5" />
                                              <span>Vendor &amp; Material Ledger ({vendorList.length})</span>
                                            </button>

                                            <button
                                              onClick={() => setActiveTab('ledger')}
                                              className={`pb-2.5 px-0.5 text-[13px] font-medium border-b-2 flex items-center gap-1.5 transition-colors shrink-0 ${activeTab === 'ledger'
                                                ? 'border-[#635bff] text-[#635bff]'
                                                : 'border-transparent text-[#4f566b] hover:text-[#1a1f36]'
                                                }`}
                                            >
            <Receipt className="w-3.5 h-3.5" />
            <span>Full History ({payments.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('site_budget')}
            className = {`pb-2.5 px-0.5 text-[13px] font-medium border-b-2 flex items-center gap-1.5 transition-colors shrink-0 ${activeTab === 'site_budget'
                                                    ? 'border-[#635bff] text-[#635bff]'
                                                    : 'border-transparent text-[#4f566b] hover:text-[#1a1f36]'
                                                }`}
                                            >
                                              <TrendingUp className="w-3.5 h-3.5" />
                                              <span>Site Budget &amp; P&amp;L</span>
                                            </button>

                                            <button
                                              onClick={() => setActiveTab('ocr')}
                                              className={`pb-2.5 px-0.5 text-[13px] font-medium border-b-2 flex items-center gap-1.5 transition-colors shrink-0 ${activeTab === 'ocr'
                                                ? 'border-[#635bff] text-[#635bff]'
                                                : 'border-transparent text-[#4f566b] hover:text-[#1a1f36]'
                                                }`}
                                            >
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI Payment Scanner</span>
          </button>

          <button
            onClick={() => {
              setRazorpayXWorker(null);
              setShowRazorpayXModal(true);
            }}
            className="pb-2.5 px-0.5 text-[13px] font-medium border-b-2 border-transparent text-[#4f566b] hover:text-[#635bff] flex items-center gap-1.5 transition-colors shrink-0"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>RazorpayX Instant Payouts</span>
          </button>
        </nav>
      </div>

      {/* 4. Tab Content: Attendance & Hajri Wages (ONLY Enrolled Attendance Workers) */}
      {activeTab === 'attendance' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-[#8792a2] absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search worker by name, code, phone..."
                className="w-full pl-9 pr-3 py-1.5 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] placeholder:text-[#8792a2] focus:outline-none focus:border-[#635bff]"
              />
            </div>

            <div className="text-[12.5px] text-[#697386]">
              Registered Workers Hajri Calculation ({filteredAttendanceSummaries.length} workers)
            </div>
          </div>

          <div className="border border-[#e3e8ee] rounded-lg bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#e3e8ee] bg-[#f7f9fc] text-[12px] font-medium text-[#4f566b]">
                    <th className="py-2.5 px-4 font-medium">Worker Name</th>
                    <th className="py-2.5 px-4 font-medium">Phone / Code</th>
                    <th className="py-2.5 px-4 text-center font-medium">Hajri Earned</th>
                    <th className="py-2.5 px-4 text-right font-medium">Hajri Wages (₹)</th>
                    <th className="py-2.5 px-4 text-right font-medium">Advances Deducted (₹)</th>
                    <th className="py-2.5 px-4 text-right font-medium">Net Payable Balance (₹)</th>
                    <th className="py-2.5 px-4 text-center font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e3e8ee] text-[13px]">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-[#697386]">
                        Loading attendance &amp; wage balances...
                      </td>
                    </tr>
                  ) : filteredAttendanceSummaries.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-[#697386]">
                        No registered workers found. Enroll workers from the Workers page.
                      </td>
                    </tr>
                  ) : (
                    filteredAttendanceSummaries.map((summary) => {
                      const isPositive = summary.netPayableBalance >= 0;
                      const matchedWorker = getWorkerForEntry({ id: summary.workerId, code: summary.workerCode, name: summary.workerName });

                      return (
                        <tr key={summary.workerId} className="hover:bg-[#fafbfc] transition-colors">
                          <td className="py-3 px-4">
                            <div
                              onClick={() => {
                                if (matchedWorker) setSelectedDossierWorker(matchedWorker);
                              }}
                              className={matchedWorker ? "cursor-pointer group" : ""}
                              title={matchedWorker ? "Click to view full worker profile dossier" : ""}
                            >
                              <div className="font-medium text-[#1a1f36] group-hover:text-[#635bff] flex items-center gap-1.5 transition-colors">
                                <span>{summary.workerName}</span>
                                {matchedWorker && <ExternalLink className="w-3 h-3 text-[#8792a2] group-hover:text-[#635bff] shrink-0" />}
                              </div>
                              <div className="flex items-center gap-1.5 mt-0.5">
                                <span className="text-[11px] text-[#697386] font-mono">
                                  {summary.workerCode || 'WRK-ID'}
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-[#f7f9fc] text-[11px] font-medium text-[#4f566b] border border-[#e3e8ee] tabular-nums">
                                  ₹{summary.dailyRate}/day
                                </span>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono text-[12.5px] text-[#4f566b]">
                            {summary.phone || '—'}
                          </td>
                          <td className="py-3 px-4 text-center font-medium text-[#1a1f36] tabular-nums">
                            <span className="px-2 py-0.5 rounded bg-[#f7f9fc] text-[#3c4257] text-[12px] border border-[#e3e8ee]">
                              {summary.totalHajriEarned} Hajri
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right font-medium text-[#1a1f36] tabular-nums">
                            ₹{summary.totalEarnedAmount.toLocaleString('en-IN')}
                            <span className="block text-[11px] text-[#697386] font-normal">
                              {summary.totalHajriEarned} × ₹{summary.dailyRate}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right font-medium text-rose-700 tabular-nums">
                            ₹{summary.totalAdvancesPaid.toLocaleString('en-IN')}
                          </td>
                          <td className="py-3 px-4 text-right font-semibold tabular-nums">
                            <span className={isPositive ? 'text-emerald-700' : 'text-amber-700'}>
                              ₹{summary.netPayableBalance.toLocaleString('en-IN')}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              {matchedWorker && (
                                <button
                                  onClick={() => setSelectedDossierWorker(matchedWorker)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white hover:bg-[#f7f9fc] text-[#3c4257] font-medium text-[12px] border border-[#d8dee4] transition-colors"
                                  title="View Full Profile Dossier"
                                >
                                  <Eye className="w-3 h-3 text-[#697386]" />
                                  <span>Profile</span>
                                </button>
                              )}
                              <button
                                onClick={() => handleOpenPaymentModal(summary.workerId, false)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white hover:bg-[#f7f9fc] text-[#3c4257] font-medium text-[12px] border border-[#d8dee4] transition-colors"
                              >
                                <Plus className="w-3 h-3 text-[#697386]" />
                                <span>Give Advance</span>
                              </button>

                              <button
                                onClick={() => {
                                  setRazorpayXWorker(matchedWorker || null);
                                  setShowRazorpayXModal(true);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white hover:bg-[#f7f9fc] text-[#635bff] font-medium text-[12px] border border-[#d8dee4] transition-colors"
                                title="Instant RazorpayX Payout for this worker"
                              >
                                <Zap className="w-3 h-3" />
                                <span>Pay</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 5. Tab Content: Worker Payments Done */}
      {activeTab === 'worker_payments' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-[#8792a2] absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search worker by name, remark, UPI..."
                className="w-full pl-9 pr-3 py-1.5 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] placeholder:text-[#8792a2] focus:outline-none focus:border-[#635bff]"
              />
            </div>

            <button
              onClick={() => handleOpenPaymentModal(undefined, false)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white text-[12.5px] font-medium transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Record Worker Advance</span>
            </button>
          </div>

          {selectedWorkerPaymentIds.length > 0 && (() => {
            const selectedItems = filteredWorkerPayments.filter((p) => selectedWorkerPaymentIds.includes(p.id));
            const selectedTotal = selectedItems.reduce((sum, p) => sum + p.amount, 0);
            return (
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-lg bg-[#f5f3ff] border border-[#e0dcff] text-[12.5px]">
                <div className="flex items-center gap-2.5 text-[#1a1f36]">
                  <span className="font-semibold tabular-nums">{selectedItems.length} selected</span>
                  <span className="text-[#697386]">·</span>
                  <span className="text-[#4f566b] tabular-nums">Total: ₹{selectedTotal.toLocaleString('en-IN')}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenBulkMigration(selectedItems, 'vendor')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white text-[12px] font-medium transition-colors"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    <span>Move {selectedItems.length} to Vendor</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedWorkerPaymentIds([])}
                    className="px-2.5 py-1.5 rounded-md bg-white border border-[#d8dee4] hover:bg-[#f7f9fc] text-[#4f566b] text-[12px] font-medium transition-colors"
                  >
                    Clear
                  </button>
                </div>
              </div>
            );
          })()}

          <div className="border border-[#e3e8ee] rounded-lg bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#e3e8ee] bg-[#f7f9fc] text-[12px] font-medium text-[#4f566b]">
                    <th className="py-2.5 px-3 w-10 text-center">
                      <input
                        type="checkbox"
                        checked={filteredWorkerPayments.length > 0 && filteredWorkerPayments.every((p) => selectedWorkerPaymentIds.includes(p.id))}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedWorkerPaymentIds(filteredWorkerPayments.map((p) => p.id));
                          } else {
                            setSelectedWorkerPaymentIds([]);
                          }
                        }}
                        className="w-4 h-4 rounded border-[#d8dee4] text-[#635bff] focus:ring-[#635bff] cursor-pointer"
                        title="Select all visible worker payments"
                      />
                    </th>
                    <th className="py-2.5 px-4 font-medium">Date</th>
                    <th className="py-2.5 px-4 font-medium">Worker / Payee Name</th>
                    <th className="py-2.5 px-4 font-medium">Category</th>
                    <th className="py-2.5 px-4 font-medium">Method</th>
                    <th className="py-2.5 px-4 text-right font-medium">Amount (₹)</th>
                    <th className="py-2.5 px-4 text-center font-medium">Receipt</th>
                    <th className="py-2.5 px-4 font-medium">Recorded By</th>
                    <th className="py-2.5 px-4 text-center font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e3e8ee] text-[13px]">
                  {loading ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-[#697386]">
                        Loading worker payments...
                      </td>
                    </tr>
                  ) : filteredWorkerPayments.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-[#697386]">
                        No worker payments or advances recorded yet. Send payment screenshot on WhatsApp with caption &apos;w&apos; or &apos;workerName, w&apos;.
                      </td>
                    </tr>
                  ) : (
                    filteredWorkerPayments.map((p) => {
                      const matchedWorker = getWorkerForEntry({ id: p.workerId, code: p.workerCode, name: p.workerName || p.paidTo });
                      const isChecked = selectedWorkerPaymentIds.includes(p.id);
                      return (
                        <tr key={p.id} className={`transition-colors ${isChecked ? 'bg-[#f5f3ff]/60' : 'hover:bg-[#fafbfc]'}`}>
                          <td className="py-3 px-3 text-center">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleWorkerPaymentSelection(p.id)}
                              className="w-4 h-4 rounded border-[#d8dee4] text-[#635bff] focus:ring-[#635bff] cursor-pointer"
                            />
                          </td>
                          <td className="py-3 px-4 font-medium text-[#3c4257] tabular-nums">
                            <div>{p.paymentDate}</div>
                            {p.paymentTime && (
                              <span className="text-[11px] text-[#697386] font-normal">{p.paymentTime}</span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            {renderPayeeCell(p, false)}
                          </td>
                          <td className="py-3 px-4">
                            <span className="px-2 py-0.5 rounded font-medium text-[11px] bg-[#f7f9fc] text-[#3c4257] border border-[#e3e8ee]">
                              {p.category === 'advance' ? 'Advance / Kharcha' : p.category.toUpperCase()}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-[#4f566b] capitalize">
                            {p.paymentMethod}
                          </td>
                          <td className="py-3 px-4 text-right font-semibold text-[#1a1f36] tabular-nums">
                            <div className="flex items-center justify-end gap-1.5">
                              <span>₹{p.amount.toLocaleString('en-IN')}</span>
                              <button
                                onClick={() => handleOpenEditPaymentModal(p)}
                                className="p-1 text-[#8792a2] hover:text-[#635bff] rounded transition-colors"
                                title="Edit Amount or Payment Details"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-center">
                            {p.receiptPhotoUrl ? (
                              <button
                                onClick={() => setPreviewImage(p.receiptPhotoUrl || null)}
                                className="inline-flex items-center gap-1 text-[12px] font-medium text-[#635bff] hover:underline"
                                title="View Receipt"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Receipt</span>
                              </button>
                            ) : (
                              <span className="text-[#8792a2] text-[12px]">—</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-[12px] text-[#697386]">
                            {p.recordedBy?.includes('WhatsApp') ? (
                              <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                                <Sparkles className="w-3 h-3" /> WhatsApp OCR
                              </span>
                            ) : (
                              'Admin'
                            )}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              {matchedWorker && (
                                <button
                                  onClick={() => setSelectedDossierWorker(matchedWorker)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white hover:bg-[#f7f9fc] text-[#3c4257] text-[11.5px] font-medium border border-[#d8dee4] transition-colors"
                                  title="View Worker Profile Dossier"
                                >
                                  <Eye className="w-3 h-3 text-[#697386]" />
                                  <span>Profile</span>
                                </button>
                              )}
                              <button
                                onClick={() => handleOpenEditPaymentModal(p)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white hover:bg-[#f7f9fc] text-[#3c4257] text-[11.5px] font-medium border border-[#d8dee4] transition-colors"
                                title="Edit Amount or Payment Details"
                              >
                                <Pencil className="w-3 h-3 text-[#697386]" />
                                <span>Edit</span>
                              </button>
                              <button
                                onClick={() => handleOpenMigration(p, 'vendor')}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white hover:bg-[#f7f9fc] text-[#3c4257] text-[11.5px] font-medium border border-[#d8dee4] transition-colors"
                                title="Move this entry to Vendor / Material Ledger"
                              >
                                <ArrowLeftRight className="w-3 h-3 text-[#697386]" />
                                <span>Move to Vendor</span>
                              </button>
                              <button
                                onClick={() => handleDeletePayment(p.id)}
                                className="p-1 text-[#8792a2] hover:text-rose-600 transition-colors"
                                title="Move to Recycle Bin"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 5. Tab Content: Consolidated Hajri Chart & Month/Week-End Payroll Settlement */}
      {activeTab === 'consolidated' && (
        <div className="space-y-4">
          {/* Top Period Selector & Export Actions */}
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 p-4 rounded-lg bg-[#f7f9fc] border border-[#e3e8ee]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[12.5px] font-medium text-[#4f566b] flex items-center gap-1.5 mr-1">
                <CalendarRange className="w-4 h-4 text-[#697386]" />
                <span>Period:</span>
              </span>

              <button
                type="button"
                onClick={() => setPeriodFilter('all')}
                                              className = {`px-3 py-1 rounded-md text-[12px] font-medium transition-colors ${periodFilter === 'all'
                                                    ? 'bg-[#635bff] text-white'
                                                    : 'bg-white border border-[#d8dee4] text-[#3c4257] hover:bg-[#edf1f7]'
                                                }`}
              >
                                            All Time
                                          </button>

                                          <button
                                            type="button"
                                            onClick={() => setPeriodFilter('this_month')}
                                            className={`px-3 py-1 rounded-md text-[12px] font-medium transition-colors ${periodFilter === 'this_month'
                                              ? 'bg-[#635bff] text-white'
                                              : 'bg-white border border-[#d8dee4] text-[#3c4257] hover:bg-[#edf1f7]'
                                              }`}
                                          >
                This Month
              </button>

              <button
                type="button"
                onClick={() => setPeriodFilter('last_month')}
                                            className = {`px-3 py-1 rounded-md text-[12px] font-medium transition-colors ${periodFilter === 'last_month'
                                                  ? 'bg-[#635bff] text-white'
                                                  : 'bg-white border border-[#d8dee4] text-[#3c4257] hover:bg-[#edf1f7]'
                                              }`}
              >
                                          Last Month
                                        </button>

                                        <button
                                          type="button"
                                          onClick={() => setPeriodFilter('this_week')}
                                          className={`px-3 py-1 rounded-md text-[12px] font-medium transition-colors ${periodFilter === 'this_week'
                                            ? 'bg-[#635bff] text-white'
                                            : 'bg-white border border-[#d8dee4] text-[#3c4257] hover:bg-[#edf1f7]'
                                            }`}
                                        >
                This Week (7 Days)
              </button>

              <button
                type="button"
                onClick={() => setPeriodFilter('custom')}
                                          className = {`px-3 py-1 rounded-md text-[12px] font-medium transition-colors ${periodFilter === 'custom'
                                                ? 'bg-[#635bff] text-white'
                                                : 'bg-white border border-[#d8dee4] text-[#3c4257] hover:bg-[#edf1f7]'
                                            }`}
              >
                                        Custom Range
                                      </button>
                                    </div>

                                    <div className="flex items-center gap-2 w-full lg:w-auto justify-end">
                                      <button
                                        onClick={handleExportCsv}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white border border-[#d8dee4] hover:bg-[#edf1f7] text-[#3c4257] text-[12.5px] font-medium transition-colors"
                                        title="Download Excel / CSV sheet for accountants and thekedar payroll"
                                      >
                                        <Download className="w-3.5 h-3.5 text-[#697386]" />
                                        <span>Download CSV</span>
                                      </button>

                                      <button
                                        onClick={() => handleExportKhataPdf('print', 'consolidated')}
                                        disabled={loading}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white border border-[#d8dee4] text-[#3c4257] hover:bg-[#edf1f7] text-[12.5px] font-medium transition-colors disabled:opacity-50"
                                        title="Open clean Excel-style PDF payroll sheet to print or save (no webpage UI)"
                                      >
                                        <Printer className="w-3.5 h-3.5 text-[#697386]" />
                                        <span>Print PDF</span>
                                      </button>
                                    </div>
                                  </div>

                                  {/* Custom Date Pickers if selected */}
                                  {periodFilter === 'custom' && (
                                      <div className="flex items-center gap-3 p-3 bg-[#f7f9fc] rounded-md border border-[#e3e8ee] text-[12.5px] font-medium">
                                        <span className="text-[#3c4257]">Select Date Range:</span>
                                        <input
                                          type="date"
                                          value={customStartDate}
                                          onChange={(e) => setCustomStartDate(e.target.value)}
                                          className="px-2.5 py-1 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36]"
                                        />
                                        <span className="text-[#697386]">to</span>
                                        <input
                                          type="date"
                                          value={customEndDate}
                                          onChange={(e) => setCustomEndDate(e.target.value)}
                                          className="px-2.5 py-1 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36]"
                                        />
                                      </div>
          )}

                                      {/* Search bar */}
                                      <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                                        <div className="relative w-full sm:w-80">
                                          <Search className="w-4 h-4 text-[#8792a2] absolute left-3 top-2.5" />
                                          <input
                                            type="text"
                                            value={searchQuery}
                                            onChange={(e) => setSearchQuery(e.target.value)}
                                            placeholder="Filter by worker name, code, phone..."
                                            className="w-full pl-9 pr-3 py-1.5 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] placeholder:text-[#8792a2] focus:outline-none focus:border-[#635bff]"
                                          />
                                        </div>

                                          <div className="text-[12.5px] text-[#697386]">
                                            Showing {summaries.length} total workers (Registered + Daily/Temp)
                                          </div>
                                        </div>

                                        {/* Consolidated Table */}
                                          <div className="border border-[#e3e8ee] rounded-lg bg-white overflow-hidden">
                                            <div className="overflow-x-auto">
                                              <table className="w-full text-left border-collapse">
                                                <thead>
                                                    <tr className="border-b border-[#e3e8ee] bg-[#f7f9fc] text-[12px] font-medium text-[#4f566b]">
                                                      <th className="py-2.5 px-4 font-medium">Worker / Karigar</th>
                                                      <th className="py-2.5 px-4 font-medium">Worker Type</th>
                                                      <th className="py-2.5 px-4 text-center font-medium">Hajri Days</th>
                                                      <th className="py-2.5 px-4 text-right font-medium">Rate (₹/day)</th>
                                                      <th className="py-2.5 px-4 text-right font-medium">Gross Wages (₹)</th>
                                                      <th className="py-2.5 px-4 text-right font-medium">Advances Paid (₹)</th>
                                                      <th className="py-2.5 px-4 text-right font-medium">Net Settlement (₹)</th>
                                                      <th className="py-2.5 px-4 text-center font-medium">Status</th>
                                                      <th className="py-2.5 px-4 text-center font-medium">Action</th>
                                                    </tr>
                                                </thead>
                                                  <tbody className="divide-y divide-[#e3e8ee] text-[13px]">
                                                    {loading ? (
                                                      <tr>
                                                          <td colSpan={9} className="py-8 text-center text-[#697386]">
                                                            Calculating consolidated payroll &amp; Hajri chart...
                                                          </td>
                                                      </tr>
                                                    ) : summaries.length === 0 ? (
                                                      <tr>
                                                          <td colSpan={9} className="py-8 text-center text-[#697386]">
                                                            No worker records found for the selected period.
                                                          </td>
                                                      </tr>
                                                    ) : (
                                                      summaries.map((s) => {
                                                        const isTemp = s.workerId.startsWith('temp_');
                                                        const isPositive = s.netPayableBalance > 0;
                                                        const isSettled = s.netPayableBalance === 0;
                                                        const matchedWorker = getWorkerForEntry({ id: s.workerId, code: s.workerCode, name: s.workerName });

                                                        return (
                                                              <tr key={s.workerId} className="hover:bg-[#fafbfc] transition-colors">
                                                                <td className="py-3 px-4">
                                                                  <div
                                                                    onClick={() => {
                                                                      if (matchedWorker) setSelectedDossierWorker(matchedWorker);
                                                                    }}
                                                                    className={matchedWorker ? "cursor-pointer group" : ""}
                                                                    title={matchedWorker ? "Click to view full worker profile dossier" : ""}
                                                                  >
                                                                      <div className="font-medium text-[#1a1f36] group-hover:text-[#635bff] flex items-center gap-1.5 transition-colors">
                                                                        <span>{s.workerName}</span>
                                                                        {matchedWorker && <ExternalLink className="w-3 h-3 text-[#8792a2] group-hover:text-[#635bff] shrink-0" />}
                                                                      </div>
                                                                        <div className="text-[11px] text-[#697386] font-mono">
                                                                          {s.workerCode || s.phone || '—'}
                                                                        </div>
                                                                      </div>
                                                                    </td>
                                                                      <td className="py-3 px-4">
                                                                        <span
                                                                          className={`px-2 py-0.5 rounded font-medium text-[11px] border ${isTemp
                                                                            ? 'bg-[#f7f9fc] text-[#4f566b] border-[#e3e8ee]'
                                                                            : 'bg-blue-50 text-blue-700 border-blue-200'
                                                                            }`}
                                                                        >
                              {isTemp ? 'Daily / Temp' : 'Enrolled Karigar'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center font-medium text-[#1a1f36] tabular-nums">
                            <span className="px-2 py-0.5 rounded bg-[#f7f9fc] text-[#3c4257] text-[12px] border border-[#e3e8ee]">
                              {s.totalHajriEarned} Hajri
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right text-[#4f566b] tabular-nums">
                            ₹{s.dailyRate}
                          </td>
                          <td className="py-3 px-4 text-right font-medium text-[#1a1f36] tabular-nums">
                            ₹{s.totalEarnedAmount.toLocaleString('en-IN')}
                          </td>
                          <td className="py-3 px-4 text-right font-medium text-rose-700 tabular-nums">
                            ₹{s.totalAdvancesPaid.toLocaleString('en-IN')}
                          </td>
                          <td className="py-3 px-4 text-right font-semibold tabular-nums">
                            <span
                              className={
                                isPositive
                                  ? 'text-emerald-700'
                                  : isSettled
                                  ? 'text-[#697386]'
                                  : 'text-amber-700'
                              }
                            >
                              ₹{s.netPayableBalance.toLocaleString('en-IN')}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span
                                                                          className = {`px-2 py-0.5 rounded font-medium text-[11px] ${isPositive
                                                                                ? 'bg-emerald-50 text-emerald-700'
                                                                                : isSettled
                                                                                    ? 'bg-[#f7f9fc] text-[#4f566b] border border-[#e3e8ee]'
                                                                                    : 'bg-amber-50 text-amber-800'
                              }`}
                            >
                                                                        {isPositive
                                                                          ? 'Payment Due'
                                                                          : isSettled
                                                                            ? 'Settled'
                                                                            : 'Advance Excess'}
                                                                      </span>
                                                                    </td>
                                                                        <td className="py-3 px-4 text-center">
                                                                          <div className="flex items-center justify-center gap-1.5">
                                                                            {matchedWorker && (
                                                                              <button
                                                                                onClick={() => setSelectedDossierWorker(matchedWorker)}
                                                                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white hover:bg-[#f7f9fc] text-[#3c4257] font-medium text-[11.5px] border border-[#d8dee4] transition-colors"
                                                                                title="View Full Profile Dossier"
                                                                              >
                                                                                <Eye className="w-3 h-3 text-[#697386]" />
                                                                                <span>Profile</span>
                                                                              </button>
                                                                            )}
                                                                            <button
                                                                              onClick={() => handleOpenPaymentModal(s.workerId, false)}
                                                                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white hover:bg-[#f7f9fc] text-[#3c4257] font-medium text-[11.5px] border border-[#d8dee4] transition-colors"
                                                                            >
                                                                              <Plus className="w-3 h-3 text-[#697386]" />
                                                                              <span>Give Advance</span>
                                                                            </button>
                                                                          </div>
                                                                        </td>
                                                                      </tr>
                                                                      );
                    })
                  )}
                                                                    </tbody>
                                                                  </table>
                                                                </div>
                                                              </div>
                                                            </div>
      )}

                                                            {/* 6. Tab Content: Vendor & Material Ledger */}
                                                            {activeTab === 'vendors' && (
                                                              <div className="space-y-4">
                                                                <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                                                                  <div className="relative w-full sm:w-80">
                                                                    <Search className="w-4 h-4 text-[#8792a2] absolute left-3 top-2.5" />
                                                                    <input
                                                                      type="text"
                                                                      value={searchQuery}
                                                                      onChange={(e) => setSearchQuery(e.target.value)}
                                                                      placeholder="Search vendor, supplier, contractor..."
                                                                      className="w-full pl-9 pr-3 py-1.5 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] placeholder:text-[#8792a2] focus:outline-none focus:border-[#635bff]"
                                                                    />
                                                                  </div>

                                                                  <button
                                                                    onClick={() => handleOpenPaymentModal(undefined, true)}
                                                                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white text-[12.5px] font-medium transition-colors"
                                                                  >
                                                                    <Plus className="w-4 h-4" />
                                                                    <span>Record Vendor Payment</span>
                                                                  </button>
                                                                </div>

                                                                {selectedVendorKeys.length > 0 && (() => {
                                                                  const selectedVendors = vendorList.filter((v) =>
                                                                    selectedVendorKeys.includes(`${v.vendorName.toUpperCase()}::${v.category}`)
                                                                  );
                                                                  const selectedVendorPayments = selectedVendors.flatMap((v) => v.payments);
                                                                  const selectedTotal = selectedVendors.reduce((sum, v) => sum + v.totalPaid, 0);
                                                                  return (
                                                                    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-lg bg-[#f5f3ff] border border-[#e0dcff] text-[12.5px]">
                                                                      <div className="flex items-center gap-2.5 text-[#1a1f36]">
                                                                        <span className="font-semibold tabular-nums">
                                                                          {selectedVendors.length} vendor(s) selected ({selectedVendorPayments.length} bills)
                                                                        </span>
                                                                        <span className="text-[#697386]">·</span>
                                                                        <span className="text-[#4f566b] tabular-nums">Total: ₹{selectedTotal.toLocaleString('en-IN')}</span>
                                                                      </div>
                                                                      <div className="flex flex-wrap items-center gap-2">
                                                                        <button
                                                                          type="button"
                                                                          onClick={() => handleOpenBulkMigration(selectedVendorPayments, 'worker')}
                                                                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white text-[12px] font-medium transition-colors"
                                                                        >
                                                                          <ArrowLeftRight className="w-3.5 h-3.5" />
                                                                          <span>Move to Worker ({selectedVendorPayments.length})</span>
                                                                        </button>
                                                                        <button
                                                                          type="button"
                                                                          onClick={() =>
                                                                            handleOpenBulkSiteInward(
                                                                              selectedVendorPayments,
                                                                              `${selectedVendors.length} vendor(s) · ${selectedVendorPayments.length} bill(s)`
                                                                            )
                                                                          }
                                                                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white hover:bg-[#eefcf6] text-emerald-700 border border-[#bcead5] text-[12px] font-medium transition-colors"
                                                                        >
                                                                          <Package className="w-3.5 h-3.5 text-emerald-600" />
                                                                          <span>Inward to Site</span>
                                                                        </button>
                                                                        <button
                                                                          type="button"
                                                                          onClick={() => setSelectedVendorKeys([])}
                                                                          className="px-2.5 py-1.5 rounded-md bg-white border border-[#d8dee4] hover:bg-[#f7f9fc] text-[#4f566b] text-[12px] font-medium transition-colors"
                                                                        >
                                                                          Clear
                                                                        </button>
                                                                      </div>
                                                                    </div>
                                                                  );
                                                                })()}

                                                                  <div className="border border-[#e3e8ee] rounded-lg bg-white overflow-hidden">
                                                                    <div className="overflow-x-auto">
                                                                      <table className="w-full text-left border-collapse">
                                                                        <thead>
                                                                            <tr className="border-b border-[#e3e8ee] bg-[#f7f9fc] text-[12px] font-medium text-[#4f566b]">
                                                                              <th className="py-2.5 px-3 w-10 text-center">
                                                                                <input
                                                                                  type="checkbox"
                                                                                  checked={
                                                                                    vendorList.length > 0 &&
                                                                                    vendorList.every((v) =>
                                                                                      selectedVendorKeys.includes(`${v.vendorName.toUpperCase()}::${v.category}`)
                                                                                    )
                                                                                  }
                                                                                  onChange={(e) => {
                                                                                    if (e.target.checked) {
                                                                                      setSelectedVendorKeys(
                                                                                        vendorList.map((v) => `${v.vendorName.toUpperCase()}::${v.category}`)
                                                                                      );
                                                                                    } else {
                                                                                      setSelectedVendorKeys([]);
                                                                                    }
                                                                                  }}
                                                                                  className="w-4 h-4 rounded border-[#d8dee4] text-[#635bff] focus:ring-[#635bff] cursor-pointer"
                                                                                  title="Select all visible vendors"
                                                                                />
                                                                              </th>
                                                                              <th className="py-2.5 px-4 font-medium">Vendor / Supplier / Entity</th>
                                                                              <th className="py-2.5 px-4 font-medium">Category</th>
                                                                              <th className="py-2.5 px-4 text-center font-medium">Bills Count</th>
                                                                              <th className="py-2.5 px-4 font-medium">Latest Bill Date</th>
                                                                              <th className="py-2.5 px-4 text-right font-medium">Total Paid (₹)</th>
                                                                              <th className="py-2.5 px-4 text-center font-medium">Action</th>
                                                                            </tr>
                                                                        </thead>
                                                                          <tbody className="divide-y divide-[#e3e8ee] text-[13px]">
                                                                            {loading ? (
                                                                              <tr>
                                                                                  <td colSpan={7} className="py-8 text-center text-[#697386]">
                                                                                    Loading vendor ledger...
                                                                                  </td>
                                                                              </tr>
                                                                            ) : vendorList.length === 0 ? (
                                                                              <tr>
                                                                                  <td colSpan={7} className="py-8 text-center text-[#697386]">
                                                                                    No vendor / material payments recorded yet.
                                                                                  </td>
                                                                              </tr>
                                                                            ) : (
                                                                              vendorList.map((v) => {
                                                                                const latestPayment = v.payments[0];
                                                                                const vendorKey = `${v.vendorName.toUpperCase()}::${v.category}`;
                                                                                const isVendorChecked = selectedVendorKeys.includes(vendorKey);
                                                                                const vendorSlug = encodeURIComponent(`${v.vendorName.toLowerCase().replace(/\s+/g, '-')}-${v.category}`);
                                                                                const assignedSiteNames = Array.from(
                                                                                  new Set(
                                                                                    v.payments
                                                                                      .map((p) => {
                                                                                        const inw = materialInwards.find(
                                                                                          (m) => m.paymentLedgerId === p.id || (p.materialInwardId && m.id === p.materialInwardId)
                                                                                        );
                                                                                        return inw?.siteName || p.siteName;
                                                                                      })
                                                                                      .filter(Boolean)
                                                                                  )
                                                                                ) as string[];

                                                                                return (
                                                                                      <tr key={`${v.vendorName}-${v.category}`} className={`transition-colors ${isVendorChecked ? 'bg-[#f5f3ff]/60' : 'hover:bg-[#fafbfc]'}`}>
                                                                                        <td className="py-3 px-3 text-center">
                                                                                          <input
                                                                                            type="checkbox"
                                                                                            checked={isVendorChecked}
                                                                                            onChange={() => toggleVendorKeySelection(vendorKey)}
                                                                                            className="w-4 h-4 rounded border-[#d8dee4] text-[#635bff] focus:ring-[#635bff] cursor-pointer"
                                                                                          />
                                                                                        </td>
                                                                                        <td className="py-3 px-4">
                                                                                          <Link
                                                                                            href={`/vendors/${vendorSlug}`}
                                                                                            className="font-medium text-[#1a1f36] hover:text-[#635bff] uppercase flex items-center gap-2 group transition-colors"
                                                                                          >
                                                                                            <Building2 className="w-3.5 h-3.5 text-[#697386] shrink-0" />
                                                                                            <span className="group-hover:underline">{v.vendorName}</span>
                                                                                          </Link>
                                                                                            <span className="text-[11px] text-[#697386] block ml-5 font-mono">
                                                                                              {latestPayment?.upiId || latestPayment?.paymentMethod?.toUpperCase() || 'Direct Payment'}
                                                                                            </span>
                                                                                            {/* Inward Site Tag Badge */}
                                                                                            {assignedSiteNames.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1 mt-1.5 ml-5">
                                {assignedSiteNames.map((sName) => (
                                  <button
                                    key={sName}
                                    type="button"
                                    onClick={() => handleOpenSiteInwardModal(v, latestPayment)}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-50 hover:bg-emerald-100 text-emerald-700 transition-colors cursor-pointer"
                                    title="Click to edit or change site allocation"
                                  >
                                    <Package className="w-3 h-3 text-emerald-600" />
                                    <span>Inward: {sName}</span>
                                    <Pencil className="w-2.5 h-2.5 text-emerald-600 ml-0.5 opacity-60" />
                                  </button>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <span className="px-2 py-0.5 rounded font-medium text-[11px] capitalize bg-amber-50 text-amber-800">
                              {v.category || 'Vendor / Expense'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center font-medium text-[#3c4257] tabular-nums">
                            <span className="px-2 py-0.5 rounded bg-[#f7f9fc] text-[#4f566b] text-[11.5px] border border-[#e3e8ee]">
                              {v.billsCount} Bills
                            </span>
                          </td>
                          <td className="py-3 px-4 text-[#4f566b] tabular-nums">
                            {v.latestDate}
                          </td>
                          <td className="py-3 px-4 text-right font-semibold text-[#1a1f36] tabular-nums">
                            ₹{v.totalPaid.toLocaleString('en-IN')}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <div className="flex items-center justify-center gap-1.5 flex-wrap">
                              <Link
                                href={`/vendors/${vendorSlug}`}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white hover:bg-[#f7f9fc] text-[#3c4257] text-[11.5px] font-medium border border-[#d8dee4] transition-colors"
                                title="View Vendor Profile & Dossier"
                              >
                                <Eye className="w-3 h-3 text-[#697386]" />
                                <span>Profile</span>
                              </Link>
                              {latestPayment?.receiptPhotoUrl && (
                                <button
                                  onClick={() => setPreviewImage(latestPayment.receiptPhotoUrl || null)}
                                  className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#635bff] hover:underline px-1.5"
                                  title="View Receipt"
                                >
                                  <Eye className="w-3 h-3" />
                                  <span>Receipt</span>
                                </button>
                              )}
                              {latestPayment && (
                                <button
                                  onClick={() => handleOpenMigration(latestPayment, 'worker')}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white hover:bg-[#f7f9fc] text-[#3c4257] text-[11.5px] font-medium border border-[#d8dee4] transition-colors"
                                  title="Move this entry to Worker Advance Khata"
                                >
                                  <ArrowLeftRight className="w-3 h-3 text-[#697386]" />
                                  <span>Move to Worker</span>
                                </button>
                              )}
                              {latestPayment && (
                                <button
                                  onClick={() => handleOpenSiteInwardModal(v, latestPayment)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white hover:bg-[#f7f9fc] text-emerald-700 text-[11.5px] font-medium border border-[#d8dee4] transition-colors"
                                  title={
                                    assignedSiteNames.length > 0
                                      ? 'Change Assigned Site or Unlink Material Inward'
                                      : 'Assign to Site Material Inward Register'
                                  }
                                >
                                  {assignedSiteNames.length > 0 ? (
                                    <>
                                      <Pencil className="w-3 h-3 text-emerald-600" />
                                      <span>Change Site</span>
                                    </>
                                  ) : (
                                    <>
                                      <Package className="w-3 h-3 text-emerald-600" />
                                      <span>Inward to Site</span>
                                    </>
                                  )}
                                </button>
                              )}
                              <button
                                onClick={() => handleDeleteVendor(v)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white hover:bg-rose-50 text-[#697386] hover:text-rose-700 text-[11.5px] font-medium border border-[#d8dee4] transition-colors"
                                title={`Delete all ${v.billsCount} payment record(s) for ${v.vendorName}`}
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Delete</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 6. Tab Content: Payments History Ledger */}
      {activeTab === 'ledger' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-[#8792a2] absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search payments by name, UPI, notes..."
                className="w-full pl-9 pr-3 py-1.5 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] placeholder:text-[#8792a2] focus:outline-none focus:border-[#635bff]"
              />
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[12.5px] font-medium text-[#4f566b]">Category:</span>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-3 py-1.5 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#3c4257] focus:outline-none focus:border-[#635bff]"
              >
                <option value="all">All Categories</option>
                <option value="advance">Worker Advance</option>
                <option value="travelling">Travelling</option>
                <option value="vendor">Vendor / Supplier</option>
                <option value="material">Material Expense</option>
                <option value="equipment">Machinery / Equipment</option>
                <option value="wage">Wage Settlement</option>
                <option value="client_receipt">Client Milestone Receipt</option>
              </select>
            </div>
          </div>

          {selectedLedgerPaymentIds.length > 0 && (() => {
            const selectedItems = filteredPayments.filter((p) => selectedLedgerPaymentIds.includes(p.id));
            const selectedTotal = selectedItems.reduce((sum, p) => sum + p.amount, 0);
            const migrationEligible = selectedItems.filter((p) => !isClientMilestoneReceipt(p));
            const inwardEligible = selectedItems.filter(
              (p) => !isClientMilestoneReceipt(p) && p.category !== 'advance' && p.category !== 'travelling' && p.category !== 'wage'
            );
            return (
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-lg bg-[#f5f3ff] border border-[#e0dcff] text-[12.5px]">
                <div className="flex items-center gap-2.5 text-[#1a1f36]">
                  <span className="font-semibold tabular-nums">{selectedItems.length} selected</span>
                  <span className="text-[#697386]">·</span>
                  <span className="text-[#4f566b] tabular-nums">Total: ₹{selectedTotal.toLocaleString('en-IN')}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {migrationEligible.length > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleOpenBulkMigration(migrationEligible, 'worker')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white hover:bg-[#f7f9fc] text-[#3c4257] border border-[#d8dee4] text-[12px] font-medium transition-colors"
                      >
                        <ArrowLeftRight className="w-3.5 h-3.5 text-[#697386]" />
                        <span>Move to Worker</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenBulkMigration(migrationEligible, 'vendor')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white text-[12px] font-medium transition-colors"
                      >
                        <ArrowLeftRight className="w-3.5 h-3.5" />
                        <span>Move to Vendor</span>
                      </button>
                    </>
                  )}
                  {inwardEligible.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        handleOpenBulkSiteInward(
                          inwardEligible,
                          `${inwardEligible.length} vendor/material entry(s)`
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white hover:bg-[#eefcf6] text-emerald-700 border border-[#bcead5] text-[12px] font-medium transition-colors"
                    >
                      <Package className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Inward to Site ({inwardEligible.length})</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedLedgerPaymentIds([])}
                    className="px-2.5 py-1.5 rounded-md bg-white border border-[#d8dee4] hover:bg-[#f7f9fc] text-[#4f566b] text-[12px] font-medium transition-colors"
                  >
                    Clear
                  </button>
                </div>
              </div>
            );
          })()}

          <div className="border border-[#e3e8ee] rounded-lg bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#e3e8ee] bg-[#f7f9fc] text-[12px] font-medium text-[#4f566b]">
                    <th className="py-2.5 px-3 w-10 text-center">
                      <input
                        type="checkbox"
                        checked={filteredPayments.length > 0 && filteredPayments.every((p) => selectedLedgerPaymentIds.includes(p.id))}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedLedgerPaymentIds(filteredPayments.map((p) => p.id));
                          } else {
                            setSelectedLedgerPaymentIds([]);
                          }
                        }}
                        className="w-4 h-4 rounded border-[#d8dee4] text-[#635bff] focus:ring-[#635bff] cursor-pointer"
                        title="Select all visible history rows"
                      />
                    </th>
                    <th className="py-2.5 px-4 font-medium">Date</th>
                    <th className="py-2.5 px-4 font-medium">Paid To / Receiver</th>
                    <th className="py-2.5 px-4 font-medium">Category</th>
                    <th className="py-2.5 px-4 font-medium">Method</th>
                    <th className="py-2.5 px-4 font-medium">Amount (₹)</th>
                    <th className="py-2.5 px-4 font-medium">Receipt</th>
                    <th className="py-2.5 px-4 font-medium">Recorded By</th>
                    <th className="py-2.5 px-4 text-center font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e3e8ee] text-[13px]">
                  {loading ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-[#697386]">
                        Loading transaction ledger...
                      </td>
                    </tr>
                  ) : filteredPayments.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-[#697386]">
                        No payment records found.
                      </td>
                    </tr>
                  ) : (
                    filteredPayments.map((p) => {
                      const isLedgerChecked = selectedLedgerPaymentIds.includes(p.id);
                      return (
                        <tr key={p.id} className={`transition-colors ${isLedgerChecked ? 'bg-[#f5f3ff]/60' : 'hover:bg-[#fafbfc]'}`}>
                          <td className="py-3 px-3 text-center">
                            <input
                              type="checkbox"
                              checked={isLedgerChecked}
                              onChange={() => toggleLedgerPaymentSelection(p.id)}
                              className="w-4 h-4 rounded border-[#d8dee4] text-[#635bff] focus:ring-[#635bff] cursor-pointer"
                            />
                          </td>
                          <td className="py-3 px-4 tabular-nums">
                            <div className="font-medium text-[#1a1f36]">{p.paymentDate}</div>
                            {p.paymentTime && (
                              <span className="text-[11px] text-[#697386]">{p.paymentTime}</span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            {renderPayeeCell(p, p.category !== 'advance' && p.category !== 'travelling')}
                          </td>
                          <td className="py-3 px-4">
                            <span className={`px-2 py-0.5 rounded font-medium text-[11px] ${
                              isClientMilestoneReceipt(p)
                                ? 'bg-[#eefcf6] text-[#00875a] border border-[#bcead5]'
                                : p.category === 'advance' || p.category === 'travelling'
                                  ? 'bg-[#f7f9fc] text-[#3c4257] border border-[#e3e8ee]'
                                  : 'bg-amber-50 text-amber-800'
                            }`}>
                              {isClientMilestoneReceipt(p)
                                ? 'CLIENT RECEIPT'
                                : p.category === 'advance'
                                  ? 'Worker Advance'
                                  : p.category === 'travelling'
                                    ? 'Travelling'
                                    : p.category.toUpperCase()}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-[#4f566b] capitalize">
                            {p.paymentMethod}
                            {p.upiId && <span className="block text-[11px] text-[#697386] font-mono">{p.upiId}</span>}
                          </td>
                          <td className={`py-3 px-4 font-semibold tabular-nums ${isClientMilestoneReceipt(p) ? 'text-[#00875a]' : 'text-[#1a1f36]'}`}>
                            {isClientMilestoneReceipt(p) ? `+₹${p.amount.toLocaleString('en-IN')}` : `₹${p.amount.toLocaleString('en-IN')}`}
                          </td>
                          <td className="py-3 px-4">
                            {p.receiptPhotoUrl ? (
                              <button
                                onClick={() => setPreviewImage(p.receiptPhotoUrl || null)}
                                className="inline-flex items-center gap-1 text-[12px] font-medium text-[#635bff] hover:underline"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>View Bill</span>
                              </button>
                            ) : (
                              <span className="text-[#8792a2] text-[12px]">No Receipt</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-[12px] text-[#697386]">
                            {p.recordedBy === 'ai_screenshot_ocr' ? (
                              <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                                <Sparkles className="w-3 h-3" /> AI OCR
                              </span>
                            ) : isClientMilestoneReceipt(p) ? (
                              <span className="text-[#00875a] font-medium">Milestone Inflow</span>
                            ) : (
                              'Admin'
                            )}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              {!isClientMilestoneReceipt(p) && p.category !== 'advance' && p.category !== 'travelling' && p.category !== 'wage' && (
                                <button
                                  onClick={() => {
                                    const dummyVendor: VendorSummary = {
                                      vendorName: p.paidTo || 'Vendor / Expense',
                                      totalPaid: p.amount,
                                      billsCount: 1,
                                      latestDate: p.paymentDate,
                                      category: p.category,
                                      payments: [p],
                                    };
                                    handleOpenSiteInwardModal(dummyVendor, p);
                                  }}
                                  className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-md transition-colors"
                                  title={p.siteName || p.isMaterialInward ? "Change Assigned Site Inward" : "Assign to Site Material Inward"}
                                >
                                  <Package className="w-4 h-4" />
                                </button>
                              )}
                              {!isClientMilestoneReceipt(p) && (
                                <button
                                  onClick={() => handleOpenMigration(p)}
                                  className="p-1.5 text-[#697386] hover:text-[#635bff] hover:bg-[#f7f9fc] rounded-md transition-colors"
                                  title={
                                    p.category === 'advance' || p.category === 'kharcha' || p.category === 'travelling' || p.category === 'wage'
                                      ? "Migrate to Vendor / Material Expense"
                                      : "Migrate to Worker Advance"
                                  }
                                >
                                  <ArrowLeftRight className="w-4 h-4" />
                                </button>
                              )}
                              <button
                                onClick={() => handleDeletePayment(p.id)}
                                className="p-1.5 text-[#8792a2] hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors"
                                title="Delete Record"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 7. Tab Content: AI Payment Screenshot Scanner */}
      {activeTab === 'ocr' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left: Upload Area */}
          <div className="border border-[#e3e8ee] rounded-lg bg-white p-6 space-y-4">
            <div>
              <h3 className="text-[15px] font-semibold text-[#1a1f36]">Upload Payment Screenshot or PDF Receipt</h3>
              <p className="text-[12.5px] text-[#697386] mt-0.5">
                AI extracts Amount (₹), Beneficiary/Receiver Name, Reference/RRN, and Date automatically.
              </p>
            </div>

            <label className="flex flex-col items-center justify-center p-8 border border-dashed border-[#cbd5e1] hover:border-[#635bff] rounded-md cursor-pointer bg-[#f7f9fc] hover:bg-[#edf1f7] transition-colors text-center">
              <input
                type="file"
                accept="image/*,application/pdf,.pdf"
                onChange={handleScreenshotUpload}
                className="hidden"
              />
              <FileText className="w-6 h-6 text-[#635bff] mb-2" />
              <span className="text-[13px] font-medium text-[#1a1f36]">
                Click to select or drop payment screenshot / PDF
              </span>
              <span className="text-[12px] text-[#697386] mt-1">
                Supports UPI (GPay, PhonePe, Paytm) &amp; Bank Transfer PDF receipts
              </span>
            </label>

            {ocrImagePreview && (
              <div className="space-y-2">
                <span className="text-[12.5px] font-medium text-[#3c4257]">Uploaded Receipt Preview</span>
                <div className="relative max-h-64 overflow-hidden rounded-md border border-[#e3e8ee] bg-[#f7f9fc] flex items-center justify-center p-2">
                  {ocrImagePreview.startsWith('data:application/pdf') ? (
                    <div className="p-6 text-center space-y-2">
                      <FileText className="w-10 h-10 text-rose-500 mx-auto" />
                      <div className="text-[13px] font-medium text-[#1a1f36]">Bank Transfer PDF Document</div>
                      <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 text-[11px] font-medium">
                        PDF Receipt
                      </span>
                    </div>
                  ) : (
                    <img
                      src={ocrImagePreview}
                      alt="Payment receipt preview"
                      className="max-h-64 object-contain"
                    />
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Right: AI Extraction Preview & Category Assignment */}
          <div className="border border-[#e3e8ee] rounded-lg bg-white p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-[#e3e8ee] pb-3">
              <h3 className="text-[15px] font-semibold text-[#1a1f36] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#635bff]" />
                <span>Extracted Receipt Details</span>
              </h3>
              {ocrAmount && (
                <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-medium text-[12px] tabular-nums">
                  Detected ₹{Number(ocrAmount).toLocaleString('en-IN')}
                </span>
              )}
            </div>

            {ocrAnalyzing ? (
              <div className="py-12 text-center space-y-2">
                <RefreshCw className="w-6 h-6 text-[#635bff] animate-spin mx-auto" />
                <p className="text-[13px] font-medium text-[#1a1f36]">Analyzing payment screenshot...</p>
                <p className="text-[12px] text-[#697386]">Extracting ₹ amount, recipient name, timestamp</p>
              </div>
            ) : !ocrResult ? (
              <div className="py-12 text-center text-[13px] text-[#697386]">
                Upload a payment screenshot to view AI extraction and record it in the ledger.
              </div>
            ) : (
              <div className="space-y-4 text-[13px]">
                {/* Extracted Fields */}
                <div className="grid grid-cols-2 gap-3 bg-[#f7f9fc] p-4 rounded-md border border-[#e3e8ee]">
                  <div>
                    <span className="text-[11px] text-[#697386] block">Extracted Amount</span>
                    <span className="text-lg font-semibold text-[#1a1f36] tabular-nums">
                      {ocrAmount ? `₹${Number(ocrAmount).toLocaleString('en-IN')}` : 'Not Detected'}
                    </span>
                  </div>

                  <div>
                    <span className="text-[11px] text-[#697386] block">Payment App</span>
                    <span className="font-medium text-[#1a1f36] uppercase">{ocrResult.paymentMethod || 'UPI'}</span>
                  </div>

                  <div>
                    <span className="text-[11px] text-[#697386] block">Paid To (OCR)</span>
                    <span className="font-medium text-[#1a1f36]">{ocrResult.receiverName || '—'}</span>
                  </div>

                  <div>
                    <span className="text-[11px] text-[#697386] block">UPI ID</span>
                    <span className="font-mono text-[#4f566b] text-[12px]">{ocrResult.upiId || '—'}</span>
                  </div>

                  <div>
                    <span className="text-[11px] text-[#697386] block">Date &amp; Time</span>
                    <span className="font-medium text-[#3c4257]">
                      {ocrResult.timestampStr || 'Today'}
                    </span>
                  </div>

                  <div>
                    <span className="text-[11px] text-[#697386] block">Confidence Score</span>
                    <span className="font-medium text-emerald-700 tabular-nums">{Math.round(ocrResult.confidence * 100)}% Match</span>
                  </div>
                </div>

                {/* Editable Fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1">
                    <label className="text-[12.5px] font-medium text-[#3c4257] flex items-center justify-between">
                      <span>Amount (₹) *</span>
                      <span className="text-[11px] text-emerald-700">Auto-Detected</span>
                    </label>
                    <input
                      type="number"
                      required
                      min="1"
                      step="any"
                      value={ocrAmount}
                      onChange={(e) => setOcrAmount(e.target.value)}
                      placeholder="e.g. 50000"
                      className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[13px] font-semibold text-[#1a1f36] focus:outline-none focus:border-[#635bff] tabular-nums"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[12.5px] font-medium text-[#3c4257] flex items-center justify-between">
                      <span>Paid To (Receiver Name) *</span>
                      <span className="text-[11px] text-emerald-700">Auto-Detected</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={ocrPaidToName}
                      onChange={(e) => setOcrPaidToName(e.target.value)}
                      placeholder="e.g. MOHD JAKIR"
                      className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff] uppercase"
                    />
                  </div>
                </div>

                {/* Category Selector */}
                <div className="space-y-1">
                  <label className="text-[12.5px] font-medium text-[#3c4257]">
                    Khata Category (Worker Advance vs Vendor/Supplier) *
                  </label>
                  <select
                    value={ocrCategory}
                    onChange={(e) => setOcrCategory(e.target.value as PaymentCategory)}
                    className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                  >
                    <option value="vendor">Vendor / Material Supplier (Not a worker)</option>
                    <option value="advance">Worker Advance / Peshgi (Enrolled Worker)</option>
                    <option value="material">Material Purchase (Cement, Sand, Slabs)</option>
                    <option value="equipment">Machinery / JCB / Equipment Rental</option>
                    <option value="other">Site Petty Cash / Other Kharcha</option>
                  </select>
                </div>

                <p className="text-[11.5px] text-[#697386]">
                  {ocrCategory === 'advance'
                    ? 'Records advance against enrolled worker and reconciles with their Hajri.'
                    : 'Records payment under Vendor / Material ledger without polluting the workers list.'}
                </p>

                {ocrSaveSuccess && (
                  <div className="p-3 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-[12.5px] font-medium flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{ocrSaveSuccess}</span>
                  </div>
                )}

                <button
                  onClick={handleSaveOcrEntry}
                  disabled={submitting || !ocrAmount || parseFloat(ocrAmount) <= 0 || !ocrPaidToName.trim()}
                  className="w-full py-2.5 rounded-md bg-[#635bff] hover:bg-[#5469d4] disabled:opacity-50 text-white font-medium text-[13px] transition-colors flex items-center justify-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {submitting
                      ? 'Saving to Ledger...'
                      : `Confirm & Record ₹${Number(ocrAmount || 0).toLocaleString('en-IN')} Paid to ${ocrPaidToName.trim() || 'Recipient'}`}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 8. Tab Content: Site Budget & Cash P&L */}
      {activeTab === 'site_budget' && (
        <SiteBudgetAnalysis />
      )}

      {/* 8. Manual Payment Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-[#1a1f36]/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-[#e3e8ee] shadow-[0_15px_35px_rgba(60,66,87,0.12),0_5px_15px_rgba(0,0,0,0.06)] max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#e3e8ee] pb-3">
              <h3 className="text-base font-semibold text-[#1a1f36]">
                Record New Payment / Kharcha
              </h3>
              <button
                onClick={() => setShowModal(false)}
                className="p-1 rounded-md text-[#697386] hover:text-[#1a1f36] hover:bg-[#f7f9fc]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modalSuccess ? (
              <div className="p-4 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-[13px] font-medium flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{modalSuccess}</span>
              </div>
            ) : (
              <form onSubmit={handleSavePayment} className="space-y-3.5 text-[13px]">
                {modalError && (
                  <div className="p-3 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-[12.5px] font-medium">
                    {modalError}
                  </div>
                )}

                {/* Recipient Type Toggle: Worker vs Vendor */}
                <div className="space-y-1.5">
                  <label className="text-[12.5px] font-medium text-[#3c4257]">Payment To *</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setRecipientType('worker');
                        setFormCategory('advance');
                      }}
                      className={`py-2 px-3 rounded-md font-medium text-[12.5px] border flex items-center justify-center gap-2 transition-colors ${
                        recipientType === 'worker'
                          ? 'bg-[#f7f9fc] text-[#635bff] border-[#635bff]'
                          : 'bg-white text-[#4f566b] border-[#d8dee4] hover:bg-[#fafbfc]'
                      }`}
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>Registered Worker</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setRecipientType('vendor');
                        setFormCategory('vendor');
                      }}
                      className={`py-2 px-3 rounded-md font-medium text-[12.5px] border flex items-center justify-center gap-2 transition-colors ${
                        recipientType === 'vendor'
                          ? 'bg-[#f7f9fc] text-[#635bff] border-[#635bff]'
                          : 'bg-white text-[#4f566b] border-[#d8dee4] hover:bg-[#fafbfc]'
                      }`}
                    >
                      <Building2 className="w-3.5 h-3.5" />
                      <span>Vendor / Supplier</span>
                    </button>
                  </div>
                </div>

                {recipientType === 'worker' ? (
                  <div className="space-y-1">
                    <label className="text-[12.5px] font-medium text-[#3c4257]">Select Worker *</label>
                    <select
                      value={selectedWorkerId}
                      onChange={(e) => {
                        setSelectedWorkerId(e.target.value);
                        const w = workers.find((x) => x.id === e.target.value);
                        setFormPaidTo(w?.name || '');
                      }}
                      className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                    >
                      {workers.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name} ({w.workerCode || 'ID'}) - ₹{typeof w.dailyRate === 'number' ? w.dailyRate : 0}/day
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <label className="text-[12.5px] font-medium text-[#3c4257]">Vendor / Payee Name *</label>
                    <input
                      type="text"
                      required
                      value={formPaidTo}
                      onChange={(e) => setFormPaidTo(e.target.value)}
                      placeholder="e.g. SRI LINGALA SLAB INDUSTRIES"
                      className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] focus:outline-none focus:border-[#635bff] uppercase"
                    />
                  </div>
                )}

                {/* Amount & Date */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[12.5px] font-medium text-[#3c4257]">Amount (₹) *</label>
                    <input
                      type="number"
                      required
                      min="1"
                      step="any"
                      value={formAmount}
                      onChange={(e) => setFormAmount(e.target.value)}
                      placeholder="e.g. 5000"
                      className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] font-semibold focus:outline-none focus:border-[#635bff] tabular-nums"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[12.5px] font-medium text-[#3c4257]">Payment Date *</label>
                    <input
                      type="date"
                      required
                      value={formDate}
                      onChange={(e) => setFormDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                    />
                  </div>
                </div>

                {/* Category & Payment Method */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[12.5px] font-medium text-[#3c4257]">Category *</label>
                    <select
                      value={formCategory}
                      onChange={(e) => setFormCategory(e.target.value as PaymentCategory)}
                      className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                    >
                      {recipientType === 'worker' ? (
                        <>
                          <option value="advance">Advance / Kharcha</option>
                          <option value="wage">Wage Settlement</option>
                          <option value="bonus">Bonus</option>
                          <option value="deduction">Deduction</option>
                        </>
                      ) : (
                        <>
                          <option value="vendor">Vendor / Supplier</option>
                          <option value="material">Material Purchase</option>
                          <option value="equipment">Machinery Rental</option>
                          <option value="other">Site Expense / Other</option>
                        </>
                      )}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[12.5px] font-medium text-[#3c4257]">Method *</label>
                    <select
                      value={formMethod}
                      onChange={(e) => setFormMethod(e.target.value as PaymentMethod)}
                      className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                    >
                      <option value="gpay">Google Pay</option>
                      <option value="phonepe">PhonePe</option>
                      <option value="paytm">Paytm</option>
                      <option value="upi">Direct UPI</option>
                      <option value="bank_transfer">Bank Transfer / NEFT</option>
                      <option value="cash">Cash</option>
                    </select>
                  </div>
                </div>

                {/* UPI ID / Ref */}
                <div className="space-y-1">
                  <label className="text-[12.5px] font-medium text-[#3c4257]">UPI ID / Ref (Optional)</label>
                  <input
                    type="text"
                    value={formUpiId}
                    onChange={(e) => setFormUpiId(e.target.value)}
                    placeholder="e.g. mobile@upi"
                    className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] font-mono text-[12.5px] focus:outline-none focus:border-[#635bff]"
                  />
                </div>

                {/* Notes */}
                <div className="space-y-1">
                  <label className="text-[12.5px] font-medium text-[#3c4257]">Remarks / Purpose</label>
                  <input
                    type="text"
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    placeholder="e.g. Slab material payment / weekly cash advance"
                    className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                  />
                </div>

                <div className="pt-3 border-t border-[#e3e8ee] flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="px-4 py-1.5 rounded-md text-[13px] font-medium border border-[#d8dee4] bg-white text-[#3c4257] hover:bg-[#f7f9fc]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 py-1.5 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white font-medium text-[13px]"
                  >
                    {submitting ? 'Recording...' : 'Record Payment'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* 9. Receipt Fullscreen Preview Modal */}
      {previewImage && (
        <div className="fixed inset-0 z-50 bg-[#1a1f36]/60 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="relative max-w-lg w-full bg-white rounded-lg overflow-hidden shadow-xl border border-[#e3e8ee] space-y-3 p-4">
            <div className="flex items-center justify-between border-b border-[#e3e8ee] pb-2">
              <span className="text-[13px] font-semibold text-[#1a1f36] flex items-center gap-1.5">
                <Receipt className="w-4 h-4 text-[#697386]" />
                <span>Attached Payment Screenshot / Bill</span>
              </span>
              <button
                onClick={() => setPreviewImage(null)}
                className="p-1 text-[#697386] hover:text-[#1a1f36] rounded-md"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-[70vh] overflow-auto rounded-md bg-[#f7f9fc] flex items-center justify-center">
              <img src={previewImage} alt="Receipt preview" className="max-h-[70vh] object-contain" />
            </div>
          </div>
        </div>
      )}

      {/* 10. Migration Modal (Vendor <-> Worker) */}
      {migrationPayment && (
        <div className="fixed inset-0 z-50 bg-[#1a1f36]/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="relative max-w-md w-full bg-white rounded-lg shadow-[0_15px_35px_rgba(60,66,87,0.12),0_5px_15px_rgba(0,0,0,0.06)] border border-[#e3e8ee] p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#e3e8ee] pb-3">
              <div>
                <h3 className="text-base font-semibold text-[#1a1f36]">Migrate Payment Entry</h3>
                <p className="text-[12px] text-[#697386] tabular-nums">
                  ₹{migrationPayment.amount.toLocaleString('en-IN')} · {migrationPayment.paymentDate}
                </p>
              </div>
              <button
                onClick={() => setMigrationPayment(null)}
                className="p-1 text-[#697386] hover:text-[#1a1f36] rounded-md hover:bg-[#f7f9fc]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-[13px]">
              <label className="text-[12.5px] font-medium text-[#3c4257]">Migrate Destination *</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMigrationTargetType('worker')}
                  className={`py-2 px-3 rounded-md font-medium text-[12.5px] border flex items-center justify-center gap-2 transition-colors ${
                    migrationTargetType === 'worker'
                      ? 'bg-[#f7f9fc] text-[#635bff] border-[#635bff]'
                      : 'bg-white text-[#4f566b] border-[#d8dee4] hover:bg-[#fafbfc]'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Worker Khata</span>
                </button>

                <button
                  type="button"
                  onClick={() => setMigrationTargetType('vendor')}
                  className={`py-2 px-3 rounded-md font-medium text-[12.5px] border flex items-center justify-center gap-2 transition-colors ${
                    migrationTargetType === 'vendor'
                      ? 'bg-[#f7f9fc] text-[#635bff] border-[#635bff]'
                      : 'bg-white text-[#4f566b] border-[#d8dee4] hover:bg-[#fafbfc]'
                  }`}
                >
                  <Building2 className="w-3.5 h-3.5" />
                  <span>Vendor Ledger</span>
                </button>
              </div>

              {migrationTargetType === 'worker' ? (
                <div className="space-y-3 pt-1">
                  <div className="flex items-center gap-4 text-[12.5px] font-medium text-[#3c4257]">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        checked={migrationWorkerMode === 'registered'}
                        onChange={() => setMigrationWorkerMode('registered')}
                        className="text-[#635bff]"
                      />
                      <span>Enrolled Worker</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        checked={migrationWorkerMode === 'temp'}
                        onChange={() => setMigrationWorkerMode('temp')}
                        className="text-[#635bff]"
                      />
                      <span>Daily / Temp Worker</span>
                    </label>
                  </div>

                  {migrationWorkerMode === 'registered' ? (
                    <div className="space-y-1">
                      <label className="text-[12.5px] font-medium text-[#3c4257]">Select Worker *</label>
                      <select
                        value={migrationSelectedWorkerId}
                        onChange={(e) => {
                          setMigrationSelectedWorkerId(e.target.value);
                          const w = workers.find((x) => x.id === e.target.value);
                          if (w) setMigrationCustomName(w.name);
                        }}
                        className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] text-[13px] focus:outline-none focus:border-[#635bff]"
                      >
                        {workers.map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.name} ({w.workerCode || 'ID'}) - ₹{typeof w.dailyRate === 'number' ? w.dailyRate : 0}/day
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <label className="text-[12.5px] font-medium text-[#3c4257]">Worker / Karigar Name *</label>
                      <input
                        type="text"
                        value={migrationCustomName}
                        onChange={(e) => setMigrationCustomName(e.target.value)}
                        placeholder="e.g. RAJKUMAR"
                        className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] text-[13px] uppercase focus:outline-none focus:border-[#635bff]"
                      />
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3 pt-1">
                  <div className="space-y-1">
                    <label className="text-[12.5px] font-medium text-[#3c4257]">Vendor / Payee Name *</label>
                    <input
                      type="text"
                      value={migrationCustomName}
                      onChange={(e) => setMigrationCustomName(e.target.value)}
                      placeholder="e.g. SRI LINGALA SLAB INDUSTRIES"
                      className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] text-[13px] uppercase focus:outline-none focus:border-[#635bff]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[12.5px] font-medium text-[#3c4257]">Expense Category *</label>
                    <select
                      value={migrationVendorCategory}
                      onChange={(e) => setMigrationVendorCategory(e.target.value as PaymentCategory)}
                      className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] text-[13px] focus:outline-none focus:border-[#635bff]"
                    >
                      <option value="vendor">Vendor / Supplier</option>
                      <option value="material">Material Purchase</option>
                      <option value="equipment">Machinery Rental</option>
                      <option value="other">Site Expense / Other</option>
                    </select>
                  </div>
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-[#e3e8ee] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setMigrationPayment(null)}
                className="px-4 py-1.5 rounded-md text-[13px] font-medium border border-[#d8dee4] bg-white text-[#3c4257] hover:bg-[#f7f9fc]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  migrationSubmitting ||
                  (migrationTargetType === 'worker' &&
                    migrationWorkerMode === 'temp' &&
                    !migrationCustomName.trim()) ||
                  (migrationTargetType === 'vendor' && !migrationCustomName.trim())
                }
                onClick={handleConfirmMigration}
                className="px-4 py-1.5 rounded-md bg-[#635bff] hover:bg-[#5469d4] disabled:opacity-50 text-white font-medium text-[13px]"
              >
                {migrationSubmitting ? 'Migrating...' : 'Confirm Migration'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Contractor Edit Payment Amount & Details Modal */}
      {editingPayment && (
        <div className="fixed inset-0 z-50 bg-[#1a1f36]/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white rounded-lg p-6 space-y-4 shadow-[0_15px_35px_rgba(60,66,87,0.12),0_5px_15px_rgba(0,0,0,0.06)] border border-[#e3e8ee]">
            <div className="flex items-center justify-between border-b border-[#e3e8ee] pb-3">
              <div>
                <h2 className="text-base font-semibold text-[#1a1f36]">
                  Edit Payment Entry &amp; Amount
                </h2>
                <p className="text-[12px] text-[#697386] mt-0.5">
                  Original Payee: <span className="font-medium text-[#1a1f36]">{editingPayment.paidTo || editingPayment.workerName}</span>
                </p>
              </div>

              <button
                onClick={() => setEditingPayment(null)}
                className="p-1 text-[#697386] hover:text-[#1a1f36] rounded-md hover:bg-[#f7f9fc]"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveEditPaymentSubmit} className="space-y-3.5 text-[13px]">
              <div>
                <label className="font-medium text-[12.5px] text-[#3c4257] block mb-1">
                  Payment Amount (₹) *
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  step="any"
                  value={editAmount}
                  onChange={(e) => setEditAmount(e.target.value)}
                  placeholder="e.g. 1000"
                  className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] font-semibold text-[#1a1f36] text-base focus:outline-none focus:border-[#635bff] tabular-nums"
                />
                <span className="text-[11px] text-[#697386] mt-1 block">
                  Correct amount errors from WhatsApp OCR or manual input.
                </span>
              </div>

              <div>
                <label className="font-medium text-[12.5px] text-[#3c4257] block mb-1">
                  Payee / Worker Name *
                </label>
                <input
                  type="text"
                  required
                  value={editPaidTo}
                  onChange={(e) => setEditPaidTo(e.target.value)}
                  className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-[12.5px] text-[#3c4257] block mb-1">Payment Category *</label>
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value as PaymentCategory)}
                    className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                  >
                    <option value="advance">Worker Advance / Kharcha</option>
                    <option value="travelling">Travelling</option>
                    <option value="wage">Wage Settlement</option>
                    <option value="vendor">Vendor / Supplier</option>
                    <option value="material">Material Expense</option>
                    <option value="equipment">Machinery Rental</option>
                    <option value="other">Site Expense / Other</option>
                  </select>
                </div>

                <div>
                  <label className="font-medium text-[12.5px] text-[#3c4257] block mb-1">Payment Method *</label>
                  <select
                    value={editMethod}
                    onChange={(e) => setEditMethod(e.target.value as PaymentMethod)}
                    className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] focus:outline-none focus:border-[#635bff] uppercase"
                  >
                    <option value="gpay">GPay</option>
                    <option value="phonepe">PhonePe</option>
                    <option value="paytm">Paytm</option>
                    <option value="cash">Cash Handout</option>
                    <option value="bank">Bank Transfer</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-[12.5px] text-[#3c4257] block mb-1">Payment Date *</label>
                  <input
                    type="date"
                    required
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                  />
                </div>

                <div>
                  <label className="font-medium text-[12.5px] text-[#3c4257] block mb-1">UPI / Ref ID</label>
                  <input
                    type="text"
                    value={editUpiId}
                    onChange={(e) => setEditUpiId(e.target.value)}
                    placeholder="e.g. UPI-984021"
                    className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] font-mono text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                  />
                </div>
              </div>

              <div>
                <label className="font-medium text-[12.5px] text-[#3c4257] block mb-1">Notes / Remarks</label>
                <input
                  type="text"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="e.g. Corrected amount sent via WhatsApp"
                  className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                />
              </div>

              <div className="flex items-center gap-2 pt-3 border-t border-[#e3e8ee]">
                <button
                  type="button"
                  onClick={() => setEditingPayment(null)}
                  className="flex-1 py-2 rounded-md bg-white border border-[#d8dee4] text-[#3c4257] font-medium hover:bg-[#f7f9fc] transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editSubmitting}
                  className="flex-1 py-2 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white font-medium transition-colors"
                >
                  {editSubmitting ? 'Updating...' : 'Save Payment Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 11. Assign / Change Site Material Inward Modal */}
      {siteInwardVendor && (
        <div className="fixed inset-0 z-50 bg-[#1a1f36]/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="relative max-w-md w-full bg-white rounded-lg shadow-[0_15px_35px_rgba(60,66,87,0.12),0_5px_15px_rgba(0,0,0,0.06)] border border-[#e3e8ee] p-6 space-y-4">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#e3e8ee] pb-3">
              <div>
                <h3 className="text-base font-semibold text-[#1a1f36]">
                  {siteInwardCurrentSiteName ? 'Change Site Material Inward' : 'Inward Material to Site'}
                </h3>
                <p className="text-[12px] text-[#697386]">
                  {siteInwardVendor.vendorName} · {siteInwardVendor.billsCount} bill(s)
                </p>
              </div>
              <button
                onClick={() => {
                  setSiteInwardVendor(null);
                  setSiteInwardPayment(null);
                }}
                className="p-1 text-[#697386] hover:text-[#1a1f36] rounded-md hover:bg-[#f7f9fc]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Bill Summary Box */}
            <div className="bg-[#f7f9fc] rounded-md p-3 border border-[#e3e8ee] space-y-1.5 text-[12.5px]">
              <div className="flex items-center justify-between">
                <span className="text-[#697386]">Vendor / Supplier</span>
                <span className="text-[#1a1f36] font-medium uppercase">{siteInwardVendor.vendorName}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#697386]">Payment Amount</span>
                <span className="text-[#1a1f36] font-semibold tabular-nums">
                  ₹{siteInwardApplyToAllBills
                    ? siteInwardVendor.totalPaid.toLocaleString('en-IN')
                    : (siteInwardPayment?.amount || siteInwardVendor.totalPaid).toLocaleString('en-IN')}
                </span>
              </div>
              {siteInwardCurrentSiteName && (
                <div className="flex items-center justify-between pt-1.5 border-t border-[#e3e8ee]">
                  <span className="text-[#697386]">Currently Linked</span>
                  <span className="text-emerald-700 font-medium flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    {siteInwardCurrentSiteName}
                  </span>
                </div>
              )}
            </div>

            {/* If vendor has multiple bills */}
            {siteInwardVendor.billsCount > 1 && (
              <label className="flex items-start gap-2 p-2.5 rounded-md bg-amber-50/70 border border-amber-200 text-[12px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={siteInwardApplyToAllBills}
                  onChange={(e) => setSiteInwardApplyToAllBills(e.target.checked)}
                  className="rounded text-[#635bff] mt-0.5"
                />
                <div>
                  <span className="font-medium text-amber-900 block">
                    Apply to all {siteInwardVendor.billsCount} bills (Total ₹{siteInwardVendor.totalPaid.toLocaleString('en-IN')})
                  </span>
                  <span className="text-[11.5px] text-amber-800 block">
                    Uncheck to allocate only the latest bill (₹{(siteInwardPayment?.amount || 0).toLocaleString('en-IN')})
                  </span>
                </div>
              </label>
            )}

            {/* Site Dropdown */}
            <div className="space-y-1">
              <label className="text-[12.5px] font-medium text-[#3c4257] block">
                Select Construction Site *
              </label>
              <select
                value={siteInwardSelectedSiteId}
                onChange={(e) => setSiteInwardSelectedSiteId(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] text-[13px] focus:outline-none focus:border-[#635bff]"
              >
                <option value="">-- Choose Construction Site --</option>
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} {s.code ? `[${s.code}]` : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* Material Name / Item Description */}
            <div className="space-y-1">
              <label className="text-[12.5px] font-medium text-[#3c4257] block">Material Item / Description</label>
              <input
                type="text"
                value={siteInwardItemName}
                onChange={(e) => setSiteInwardItemName(e.target.value)}
                placeholder="e.g. Cement, Sand, Aggregates, Tiles, Steel..."
                className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] text-[13px] focus:outline-none focus:border-[#635bff]"
              />
            </div>

            {/* Material Category */}
            <div className="space-y-1">
              <label className="text-[12.5px] font-medium text-[#3c4257] block">Material Category</label>
              <select
                value={siteInwardCategory}
                onChange={(e) => setSiteInwardCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] text-[13px] focus:outline-none focus:border-[#635bff]"
              >
                <option value="General Hardware">General Hardware &amp; Supplies</option>
                <option value="Cement & Aggregates">Cement &amp; Aggregates</option>
                <option value="Steel & Iron">Steel &amp; Iron</option>
                <option value="Tiles & Flooring">Tiles &amp; Flooring</option>
                <option value="Electrical & Plumbing">Electrical &amp; Plumbing</option>
                <option value="Paint & Chemical">Paint &amp; Chemical</option>
                <option value="Wood & Carpentry">Wood &amp; Carpentry</option>
                <option value="Other">Other Material</option>
              </select>
            </div>

            {/* Modal Action Buttons */}
            <div className="flex items-center justify-between pt-3 border-t border-[#e3e8ee]">
              {siteInwardCurrentSiteName ? (
                <button
                  type="button"
                  onClick={handleUnlinkSiteInward}
                  disabled={siteInwardSubmitting}
                  className="px-3 py-1.5 rounded-md text-rose-700 hover:bg-rose-50 border border-rose-200 font-medium text-[12.5px] transition-colors"
                  title="Remove this site link from inward material register"
                >
                  Unlink from Site
                </button>
              ) : (
                <div />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSiteInwardVendor(null);
                    setSiteInwardPayment(null);
                  }}
                  disabled={siteInwardSubmitting}
                  className="px-4 py-1.5 rounded-md border border-[#d8dee4] hover:bg-[#f7f9fc] text-[#3c4257] font-medium text-[13px]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmSiteInward}
                  disabled={siteInwardSubmitting || !siteInwardSelectedSiteId}
                  className="px-4 py-1.5 rounded-md bg-[#635bff] hover:bg-[#5469d4] disabled:opacity-50 text-white font-medium text-[13px] flex items-center gap-1.5"
                >
                  {siteInwardSubmitting ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Package className="w-3.5 h-3.5" />
                      <span>{siteInwardCurrentSiteName ? 'Update Site' : 'Confirm & Inward'}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 12. Bulk Migration Modal (Multi-Select Move to Worker / Move to Vendor) */}
      {bulkMigrationPayments.length > 0 && (
        <div className="fixed inset-0 z-50 bg-[#1a1f36]/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="relative max-w-md w-full bg-white rounded-lg shadow-[0_15px_35px_rgba(60,66,87,0.12),0_5px_15px_rgba(0,0,0,0.06)] border border-[#e3e8ee] p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#e3e8ee] pb-3">
              <div>
                <h3 className="text-base font-semibold text-[#1a1f36]">
                  Bulk Migrate {bulkMigrationPayments.length} Entries
                </h3>
                <p className="text-[12px] text-[#697386] tabular-nums">
                  Total ₹{bulkMigrationPayments.reduce((s, p) => s + p.amount, 0).toLocaleString('en-IN')}
                </p>
              </div>
              <button
                onClick={() => setBulkMigrationPayments([])}
                className="p-1 text-[#697386] hover:text-[#1a1f36] rounded-md hover:bg-[#f7f9fc]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-[#f7f9fc] rounded-md p-3 border border-[#e3e8ee] space-y-1 text-[12px]">
              <div className="text-[11px] font-medium text-[#697386]">Selected Entries</div>
              <div className="space-y-1 max-h-24 overflow-y-auto">
                {bulkMigrationPayments.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-2 text-[#1a1f36]">
                    <span className="truncate">{p.paidTo || p.workerName || 'Payee'}</span>
                    <span className="font-medium tabular-nums shrink-0">₹{p.amount.toLocaleString('en-IN')}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3 text-[13px]">
              <label className="text-[12.5px] font-medium text-[#3c4257] block">Migrate Destination *</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setBulkMigrationTargetType('worker')}
                  className={`py-2 px-3 rounded-md font-medium text-[12.5px] border flex items-center justify-center gap-2 transition-colors ${
                    bulkMigrationTargetType === 'worker'
                      ? 'bg-[#f7f9fc] text-[#635bff] border-[#635bff]'
                      : 'bg-white text-[#4f566b] border-[#d8dee4] hover:bg-[#fafbfc]'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Worker Khata</span>
                </button>

                <button
                  type="button"
                  onClick={() => setBulkMigrationTargetType('vendor')}
                  className={`py-2 px-3 rounded-md font-medium text-[12.5px] border flex items-center justify-center gap-2 transition-colors ${
                    bulkMigrationTargetType === 'vendor'
                      ? 'bg-[#f7f9fc] text-[#635bff] border-[#635bff]'
                      : 'bg-white text-[#4f566b] border-[#d8dee4] hover:bg-[#fafbfc]'
                  }`}
                >
                  <Building2 className="w-3.5 h-3.5" />
                  <span>Vendor Ledger</span>
                </button>
              </div>

              {bulkMigrationTargetType === 'worker' ? (
                <div className="space-y-3 pt-1">
                  <div className="space-y-1.5 text-[12.5px] font-medium text-[#3c4257]">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        checked={bulkMigrationWorkerMode === 'preserve'}
                        onChange={() => setBulkMigrationWorkerMode('preserve')}
                        className="text-[#635bff]"
                      />
                      <span>Keep each entry&apos;s payee name (Auto-match Enrolled Workers)</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        checked={bulkMigrationWorkerMode === 'registered'}
                        onChange={() => setBulkMigrationWorkerMode('registered')}
                        className="text-[#635bff]"
                      />
                      <span>Assign all selected to one Enrolled Worker</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        checked={bulkMigrationWorkerMode === 'temp'}
                        onChange={() => setBulkMigrationWorkerMode('temp')}
                        className="text-[#635bff]"
                      />
                      <span>Assign all selected to one Daily / Temp Worker name</span>
                    </label>
                  </div>

                  {bulkMigrationWorkerMode === 'registered' && (
                    <div className="space-y-1">
                      <label className="text-[12.5px] font-medium text-[#3c4257]">Select Worker *</label>
                      <select
                        value={bulkMigrationSelectedWorkerId}
                        onChange={(e) => setBulkMigrationSelectedWorkerId(e.target.value)}
                        className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] text-[13px] focus:outline-none focus:border-[#635bff]"
                      >
                        {workers.map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.name} ({w.workerCode || 'ID'}) - ₹{typeof w.dailyRate === 'number' ? w.dailyRate : 0}/day
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {bulkMigrationWorkerMode === 'temp' && (
                    <div className="space-y-1">
                      <label className="text-[12.5px] font-medium text-[#3c4257]">Worker / Karigar Name *</label>
                      <input
                        type="text"
                        value={bulkMigrationCustomName}
                        onChange={(e) => setBulkMigrationCustomName(e.target.value)}
                        placeholder="e.g. RAJKUMAR"
                        className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] text-[13px] uppercase focus:outline-none focus:border-[#635bff]"
                      />
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3 pt-1">
                  <label className="flex items-start gap-2 p-2.5 rounded-md bg-[#f7f9fc] border border-[#e3e8ee] text-[12px] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={bulkMigrationKeepNames}
                      onChange={(e) => setBulkMigrationKeepNames(e.target.checked)}
                      className="rounded text-[#635bff] mt-0.5"
                    />
                    <div>
                      <span className="font-medium text-[#1a1f36] block">Keep each entry&apos;s existing payee name</span>
                      <span className="text-[11px] text-[#697386] block">
                        Uncheck to group all selected entries under a single vendor name.
                      </span>
                    </div>
                  </label>

                  {!bulkMigrationKeepNames && (
                    <div className="space-y-1">
                      <label className="text-[12.5px] font-medium text-[#3c4257]">Unified Vendor / Payee Name *</label>
                      <input
                        type="text"
                        value={bulkMigrationCustomName}
                        onChange={(e) => setBulkMigrationCustomName(e.target.value)}
                        placeholder="e.g. SRI LINGALA SLAB INDUSTRIES"
                        className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] text-[13px] uppercase focus:outline-none focus:border-[#635bff]"
                      />
                    </div>
                  )}

                  <div className="space-y-1">
                    <label className="text-[12.5px] font-medium text-[#3c4257]">Expense Category *</label>
                    <select
                      value={bulkMigrationVendorCategory}
                      onChange={(e) => setBulkMigrationVendorCategory(e.target.value as PaymentCategory)}
                      className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] text-[13px] focus:outline-none focus:border-[#635bff]"
                    >
                      <option value="vendor">Vendor / Supplier</option>
                      <option value="material">Material Purchase</option>
                      <option value="equipment">Machinery Rental</option>
                      <option value="other">Site Expense / Other</option>
                    </select>
                  </div>
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-[#e3e8ee] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setBulkMigrationPayments([])}
                disabled={bulkMigrationSubmitting}
                className="px-4 py-1.5 rounded-md text-[13px] font-medium border border-[#d8dee4] bg-white text-[#3c4257] hover:bg-[#f7f9fc]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  bulkMigrationSubmitting ||
                  (bulkMigrationTargetType === 'worker' &&
                    bulkMigrationWorkerMode === 'temp' &&
                    !bulkMigrationCustomName.trim()) ||
                  (bulkMigrationTargetType === 'worker' &&
                    bulkMigrationWorkerMode === 'registered' &&
                    !bulkMigrationSelectedWorkerId) ||
                  (bulkMigrationTargetType === 'vendor' &&
                    !bulkMigrationKeepNames &&
                    !bulkMigrationCustomName.trim())
                }
                onClick={handleConfirmBulkMigration}
                className="px-4 py-1.5 rounded-md bg-[#635bff] hover:bg-[#5469d4] disabled:opacity-50 text-white font-medium text-[13px]"
              >
                {bulkMigrationSubmitting ? 'Migrating...' : `Migrate ${bulkMigrationPayments.length} Entries`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 13. Bulk Site Material Inward Modal */}
      {bulkSiteInwardPayments.length > 0 && (() => {
        const linkedCount = bulkSiteInwardPayments.filter(
          (p) =>
            p.isMaterialInward ||
            Boolean(p.siteId) ||
            Boolean(p.materialInwardId) ||
            materialInwards.some((m) => m.paymentLedgerId === p.id)
        ).length;
        const totalInwardAmt = bulkSiteInwardPayments.reduce((sum, p) => sum + p.amount, 0);

        return (
          <div className="fixed inset-0 z-50 bg-[#1a1f36]/40 backdrop-blur-[2px] flex items-center justify-center p-4">
            <div className="relative max-w-md w-full bg-white rounded-lg shadow-[0_15px_35px_rgba(60,66,87,0.12),0_5px_15px_rgba(0,0,0,0.06)] border border-[#e3e8ee] p-6 space-y-4 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-[#e3e8ee] pb-3">
                <div>
                  <h3 className="text-base font-semibold text-[#1a1f36]">
                    Bulk Inward Material to Site
                  </h3>
                  <p className="text-[12px] text-[#697386]">{bulkSiteInwardLabel}</p>
                </div>
                <button
                  onClick={() => setBulkSiteInwardPayments([])}
                  className="p-1 text-[#697386] hover:text-[#1a1f36] rounded-md hover:bg-[#f7f9fc]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="bg-[#f7f9fc] rounded-md p-3 border border-[#e3e8ee] space-y-1.5 text-[12.5px]">
                <div className="flex items-center justify-between">
                  <span className="text-[#697386]">Selected Bills</span>
                  <span className="text-[#1a1f36] font-medium tabular-nums">
                    {bulkSiteInwardPayments.length} payment(s)
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#697386]">Total Value</span>
                  <span className="text-[#1a1f36] font-semibold tabular-nums">
                    ₹{totalInwardAmt.toLocaleString('en-IN')}
                  </span>
                </div>
                {linkedCount > 0 && (
                  <div className="flex items-center justify-between pt-1.5 border-t border-[#e3e8ee]">
                    <span className="text-[#697386]">Already Linked</span>
                    <span className="text-emerald-700 font-medium tabular-nums">
                      {linkedCount} of {bulkSiteInwardPayments.length}
                    </span>
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-[12.5px] font-medium text-[#3c4257] block">
                  Select Construction Site *
                </label>
                <select
                  value={bulkSiteInwardSiteId}
                  onChange={(e) => setBulkSiteInwardSiteId(e.target.value)}
                  className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] text-[13px] focus:outline-none focus:border-[#635bff]"
                >
                  <option value="">-- Choose Construction Site --</option>
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} {s.code ? `[${s.code}]` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-start gap-2 p-2.5 rounded-md bg-[#f7f9fc] border border-[#e3e8ee] text-[12px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={bulkSiteInwardUseOriginalNames}
                  onChange={(e) => setBulkSiteInwardUseOriginalNames(e.target.checked)}
                  className="rounded text-[#635bff] mt-0.5"
                />
                <div>
                  <span className="font-medium text-[#1a1f36] block">
                    Use each entry&apos;s existing note / vendor name
                  </span>
                  <span className="text-[11px] text-[#697386] block">
                    Uncheck to apply one custom material description to all selected entries.
                  </span>
                </div>
              </label>

              {!bulkSiteInwardUseOriginalNames && (
                <div className="space-y-1">
                  <label className="text-[12.5px] font-medium text-[#3c4257] block">Material Item / Description *</label>
                  <input
                    type="text"
                    value={bulkSiteInwardCustomName}
                    onChange={(e) => setBulkSiteInwardCustomName(e.target.value)}
                    placeholder="e.g. Cement, Sand, Aggregates, Tiles, Steel..."
                    className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] text-[13px] focus:outline-none focus:border-[#635bff]"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label className="text-[12.5px] font-medium text-[#3c4257] block">Material Category</label>
                <select
                  value={bulkSiteInwardCategory}
                  onChange={(e) => setBulkSiteInwardCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] text-[13px] focus:outline-none focus:border-[#635bff]"
                >
                  <option value="General Hardware">General Hardware &amp; Supplies</option>
                  <option value="Cement & Aggregates">Cement &amp; Aggregates</option>
                  <option value="Steel & Iron">Steel &amp; Iron</option>
                  <option value="Tiles & Flooring">Tiles &amp; Flooring</option>
                  <option value="Electrical & Plumbing">Electrical &amp; Plumbing</option>
                  <option value="Paint & Chemical">Paint &amp; Chemical</option>
                  <option value="Wood & Carpentry">Wood &amp; Carpentry</option>
                  <option value="Other">Other Material</option>
                </select>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-[#e3e8ee]">
                {linkedCount > 0 ? (
                  <button
                    type="button"
                    onClick={handleBulkUnlinkSiteInward}
                    disabled={bulkSiteInwardSubmitting}
                    className="px-3 py-1.5 rounded-md text-rose-700 hover:bg-rose-50 border border-rose-200 font-medium text-[12.5px] transition-colors"
                  >
                    Unlink Selected ({linkedCount})
                  </button>
                ) : (
                  <div />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBulkSiteInwardPayments([])}
                    disabled={bulkSiteInwardSubmitting}
                    className="px-4 py-1.5 rounded-md border border-[#d8dee4] hover:bg-[#f7f9fc] text-[#3c4257] font-medium text-[13px]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmBulkSiteInward}
                    disabled={
                      bulkSiteInwardSubmitting ||
                      !bulkSiteInwardSiteId ||
                      (!bulkSiteInwardUseOriginalNames && !bulkSiteInwardCustomName.trim())
                    }
                    className="px-4 py-1.5 rounded-md bg-[#635bff] hover:bg-[#5469d4] disabled:opacity-50 text-white font-medium text-[13px] flex items-center gap-1.5"
                  >
                    {bulkSiteInwardSubmitting ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Saving...</span>
                      </>
                    ) : (
                      <>
                        <Package className="w-3.5 h-3.5" />
                        <span>Confirm &amp; Inward ({bulkSiteInwardPayments.length})</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      <RecycleBinModal
        isOpen={showRecycleBin}
        onClose={() => setShowRecycleBin(false)}
        onItemRestored={loadData}
      />

      {/* Worker Profile Dossier 360° Modal */}
      {selectedDossierWorker && (
        <WorkerProfileDossierModal
          worker={selectedDossierWorker}
          onClose={() => setSelectedDossierWorker(null)}
          onWorkerUpdated={loadData}
        />
      )}

      {/* RazorpayX Payout Hub Modal */}
      <RazorpayXPayoutModal
        isOpen={showRazorpayXModal}
        onClose={() => {
          setShowRazorpayXModal(false);
          setRazorpayXWorker(null);
        }}
        workers={workers}
        summaries={summaries}
        preselectedWorker={razorpayXWorker}
        onPayoutCompleted={loadData}
      />
    </div>
  );
}

