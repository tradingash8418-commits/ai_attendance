'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Phone,
  Calendar,
  DollarSign,
  Building2,
  Receipt,
  Camera,
  CheckCircle,
  XCircle,
  Clock,
  ArrowDownLeft,
  Filter,
  Download,
  Printer,
  Sparkles,
  ExternalLink,
  Plus,
  ShieldCheck,
  X,
  CreditCard,
  Award,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  MapPin,
  Pencil,
} from 'lucide-react';
import { AttendanceService } from '@/services/attendance.service';
import { PaymentLedgerService } from '@/services/payment-ledger.service';
import { SitesService } from '@/services/sites.service';
import { WorkerPhotosService } from '@/services/workerPhotos.service';
import { generateWorkerSalarySlipPdf } from '@/lib/khata-pdf';
import { getWorkerDisplayName, getTodayDateString, formatTime } from '@/lib/formatters';
import type { Worker, WorkerPhoto } from '@/types/worker';
import type { AttendanceRecord } from '@/types/attendance';
import type { PaymentLedgerEntry, PaymentCategory, PaymentMethod } from '@/types/payment';
import type { Site } from '@/types/site';

interface WorkerProfileDossierModalProps {
  worker: Worker;
  onClose?: () => void;
  onWorkerUpdated?: () => void;
  isFullPage?: boolean;
  defaultTab?: 'overview' | 'payments' | 'attendance' | 'photos';
}

export default function WorkerProfileDossierModal({
  worker,
  onClose,
  onWorkerUpdated,
  isFullPage = false,
  defaultTab,
}: WorkerProfileDossierModalProps) {
  const today = getTodayDateString();
  const [activeTab, setActiveTab] = useState<'overview' | 'payments' | 'attendance' | 'photos'>(defaultTab || 'overview');
  const [periodFilter, setPeriodFilter] = useState<'all' | 'this_month' | 'last_month' | 'this_week' | 'custom'>('all');
  const [customStartDate, setCustomStartDate] = useState<string>(() => {
    const t = getTodayDateString();
    return `${t.slice(0, 7)}-01`;
  });
  const [customEndDate, setCustomEndDate] = useState<string>(() => getTodayDateString());

  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [payments, setPayments] = useState<PaymentLedgerEntry[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [photos, setPhotos] = useState<WorkerPhoto[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Quick Advance Modal State inside profile
  const [showAddPaymentModal, setShowAddPaymentModal] = useState<boolean>(false);
  const [payAmount, setPayAmount] = useState<string>('');
  const [payDate, setPayDate] = useState<string>(getTodayDateString());
  const [payCategory, setPayCategory] = useState<'advance' | 'wage' | 'kharcha' | 'travelling'>('advance');
  const [payMethod, setPayMethod] = useState<'gpay' | 'bank_transfer' | 'cash'>('gpay');
  const [payNotes, setPayNotes] = useState<string>('');
  const [paySubmitting, setPaySubmitting] = useState<boolean>(false);

  // Edit Existing Payment Modal State (matches Khata / Payments edit dialog)
  const [editingPayment, setEditingPayment] = useState<PaymentLedgerEntry | null>(null);
  const [editPayAmount, setEditPayAmount] = useState<string>('');
  const [editPayPaidTo, setEditPayPaidTo] = useState<string>('');
  const [editPayCategory, setEditPayCategory] = useState<PaymentCategory>('advance');
  const [editPayMethod, setEditPayMethod] = useState<PaymentMethod>('gpay');
  const [editPayDate, setEditPayDate] = useState<string>('');
  const [editPayNotes, setEditPayNotes] = useState<string>('');
  const [editPayUpiId, setEditPayUpiId] = useState<string>('');
  const [editPaySubmitting, setEditPaySubmitting] = useState<boolean>(false);

  // Image zoom modal
  const [previewReceiptUrl, setPreviewReceiptUrl] = useState<string | null>(null);

  // Interactive Month Calendar State for Attendance History Tab
  const [calendarYear, setCalendarYear] = useState<number>(() => {
    const todayParts = getTodayDateString().split('-');
    return parseInt(todayParts[0] || '2026', 10) || new Date().getFullYear();
  });
  const [calendarMonth, setCalendarMonth] = useState<number>(() => {
    const todayParts = getTodayDateString().split('-');
    return (parseInt(todayParts[1] || '9', 10) || (new Date().getMonth() + 1)) - 1; // 0-indexed
  });
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string | null>(null);

  // Dynamic Calendar On-The-Spot Edit/Add Attendance & Payment State
  const [editAttendanceMode, setEditAttendanceMode] = useState<boolean>(false);
  const [editSiteId, setEditSiteId] = useState<string>('');
  const [editHajri, setEditHajri] = useState<number>(1.0);
  const [editNotes, setEditNotes] = useState<string>('');
  const [savingAttendance, setSavingAttendance] = useState<boolean>(false);

  const [addPaymentDateMode, setAddPaymentDateMode] = useState<boolean>(false);
  const [datePayAmount, setDatePayAmount] = useState<string>('');
  const [datePayCategory, setDatePayCategory] = useState<'advance' | 'wage' | 'kharcha' | 'travelling'>('advance');
  const [datePayMethod, setDatePayMethod] = useState<'gpay' | 'bank_transfer' | 'cash'>('gpay');
  const [datePayNotes, setDatePayNotes] = useState<string>('');
  const [savingDatePayment, setSavingDatePayment] = useState<boolean>(false);

  const handlePrevMonth = () => {
    if (calendarMonth === 0) {
      setCalendarMonth(11);
      setCalendarYear((y) => y - 1);
    } else {
      setCalendarMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (calendarMonth === 11) {
      setCalendarMonth(0);
      setCalendarYear((y) => y + 1);
    } else {
      setCalendarMonth((m) => m + 1);
    }
  };

  const handleGoToCurrentMonth = () => {
    const todayParts = getTodayDateString().split('-');
    setCalendarYear(parseInt(todayParts[0] || '2026', 10) || new Date().getFullYear());
    setCalendarMonth((parseInt(todayParts[1] || '9', 10) || (new Date().getMonth() + 1)) - 1);
    setSelectedCalendarDate(null);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [allAttendance, allPayments, allSites, workerPhotos] = await Promise.all([
        AttendanceService.getAttendanceRecords({ workerId: worker.id }),
        PaymentLedgerService.getPayments(),
        SitesService.getSites(),
        WorkerPhotosService.getWorkerPhotos(worker.id).catch(() => []),
      ]);

      // Filter payments strictly matching this worker (by workerId or workerCode or exact name)
      const workerNameClean = (worker.name || '').trim().toLowerCase();
      const workerPayments = allPayments.filter((p) => {
        if (p.workerId && p.workerId === worker.id) return true;
        if (worker.workerCode && p.workerCode && p.workerCode === worker.workerCode) return true;
        if (p.workerName && p.workerName.trim().toLowerCase() === workerNameClean) return true;
        if (p.paidTo && p.paidTo.trim().toLowerCase() === workerNameClean) return true;
        return false;
      });

      setAttendanceRecords(allAttendance);
      setPayments(workerPayments);
      setSites(allSites);
      setPhotos(workerPhotos);
    } catch (err) {
      console.error('Failed to load worker dossier details:', err);
    } finally {
      setLoading(false);
    }
  }, [worker?.id, worker?.workerCode, worker?.name]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Map of siteId -> Site Name
  const siteMap = useMemo(() => {
    const map = new Map<string, string>();
    sites.forEach((s) => map.set(s.id, s.name));
    return map;
  }, [sites]);

  // Payments on selected calendar date
  const datePayments = useMemo(() => {
    if (!selectedCalendarDate) return [];
    return payments.filter((p) => p.paymentDate === selectedCalendarDate);
  }, [payments, selectedCalendarDate]);

  const [quickCustomHajri, setQuickCustomHajri] = useState<string>('');

  const handleQuickSaveHajri = async (hajriValue: number) => {
    if (!selectedCalendarDate || isNaN(hajriValue)) return;
    setSavingAttendance(true);
    try {
      const siteToUse = editSiteId || (selectedDateDetails?.records?.[0]?.siteId) || (sites[0]?.id || '');
      await AttendanceService.saveManualAttendanceRecord({
        workerId: worker.id,
        siteId: siteToUse,
        date: selectedCalendarDate,
        hajri: hajriValue,
        checkInTime: '09:00 AM',
        checkOutTime: hajriValue > 0 ? '06:00 PM' : undefined,
        notes: `Quick 1-Click (${hajriValue} Hajri) via Admin Calendar`,
        submittedBy: 'Contractor Admin',
      });

      await loadData();
      if (onWorkerUpdated) onWorkerUpdated();
      setQuickCustomHajri('');
    } catch (err) {
      console.error('Failed to quick save hajri:', err);
      alert('Error registering hajri on calendar date.');
    } finally {
      setSavingAttendance(false);
    }
  };

  const handleSaveCalendarAttendance = async () => {
    if (!selectedCalendarDate) return;
    setSavingAttendance(true);
    try {
      const siteToUse = editSiteId || (sites[0]?.id || '');
      await AttendanceService.saveManualAttendanceRecord({
        workerId: worker.id,
        siteId: siteToUse,
        date: selectedCalendarDate,
        hajri: editHajri,
        checkInTime: '09:00 AM',
        checkOutTime: editHajri > 0 ? '06:00 PM' : undefined,
        notes: editNotes || 'Manual Admin Calendar Overwrite',
        submittedBy: 'Contractor Admin',
      });

      await loadData();
      if (onWorkerUpdated) onWorkerUpdated();
      setEditAttendanceMode(false);
    } catch (err) {
      console.error('Failed to save calendar attendance record:', err);
      alert('Error updating attendance on calendar.');
    } finally {
      setSavingAttendance(false);
    }
  };

  const handleSaveCalendarPayment = async () => {
    if (!selectedCalendarDate) return;
    const amountNum = parseFloat(datePayAmount);
    if (isNaN(amountNum) || amountNum <= 0) {
      alert('Please enter a valid amount greater than 0.');
      return;
    }

    setSavingDatePayment(true);
    try {
      const siteToUse = editSiteId || (sites[0]?.id || '');
      const siteName = siteMap.get(siteToUse) || '';
      await PaymentLedgerService.recordPayment({
        paidTo: worker.name,
        workerId: worker.id,
        workerName: worker.name,
        workerCode: worker.workerCode,
        workerPhone: worker.phone,
        siteId: siteToUse,
        siteName: siteName,
        amount: amountNum,
        category: datePayCategory,
        paymentMethod: datePayMethod,
        paymentDate: selectedCalendarDate,
        notes: datePayNotes || `Advance recorded on ${selectedCalendarDate}`,
        recordedBy: 'Contractor Admin (Calendar)',
      });

      await loadData();
      if (onWorkerUpdated) onWorkerUpdated();
      setDatePayAmount('');
      setDatePayNotes('');
      setAddPaymentDateMode(false);
    } catch (err) {
      console.error('Failed to save calendar payment record:', err);
      alert('Error saving payment record for date.');
    } finally {
      setSavingDatePayment(false);
    }
  };

  // Today's Attendance Status
  const todayRecord = useMemo(() => {
    return attendanceRecords.find((r) => r.date === today);
  }, [attendanceRecords, today]);

  const matchesPeriodFilter = useCallback(
    (dateStr?: string): boolean => {
      if (periodFilter === 'all') return true;
      const d = dateStr || '';
      if (!d) return false;

      if (periodFilter === 'custom') {
        if (customStartDate && d < customStartDate) return false;
        if (customEndDate && d > customEndDate) return false;
        return true;
      }

      const now = new Date();
      const currentYear = now.getFullYear();
      const currentMonth = now.getMonth(); // 0-indexed

      if (periodFilter === 'this_month') {
        const monthPrefix = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`;
        return d.startsWith(monthPrefix);
      }

      if (periodFilter === 'last_month') {
        const prevDate = new Date(currentYear, currentMonth - 1, 1);
        const prevMonthPrefix = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;
        return d.startsWith(prevMonthPrefix);
      }

      if (periodFilter === 'this_week') {
        const oneWeekAgo = new Date();
        oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);
        const cutoffStr = oneWeekAgo.toISOString().split('T')[0] || '';
        return d >= cutoffStr;
      }

      return true;
    },
    [periodFilter, customStartDate, customEndDate]
  );

  // Filter records by period
  const filteredAttendance = useMemo(
    () => attendanceRecords.filter((r) => matchesPeriodFilter(r.date)),
    [attendanceRecords, matchesPeriodFilter]
  );

  const filteredPayments = useMemo(
    () => payments.filter((p) => matchesPeriodFilter(p.paymentDate)),
    [payments, matchesPeriodFilter]
  );

  // Calculated Metrics
  const dailyRate = typeof worker.dailyRate === 'number' && worker.dailyRate >= 0 ? worker.dailyRate : 0;

  const totalHajri = useMemo(() => {
    return filteredAttendance.reduce((sum, r) => sum + (typeof r.hajri === 'number' ? r.hajri : 0), 0);
  }, [filteredAttendance]);

  const fullDaysCount = useMemo(() => {
    return filteredAttendance.filter((r) => (typeof r.hajri === 'number' ? r.hajri : 0) === 1.0).length;
  }, [filteredAttendance]);

  const halfDaysCount = useMemo(() => {
    return filteredAttendance.filter((r) => (typeof r.hajri === 'number' ? r.hajri : 0) === 0.5).length;
  }, [filteredAttendance]);

  const overtimeCount = useMemo(() => {
    return filteredAttendance.filter((r) => (typeof r.hajri === 'number' ? r.hajri : 0) > 1.0).length;
  }, [filteredAttendance]);

  const grossEarnings = Math.round(totalHajri * dailyRate);

  const totalAdvancesPaid = useMemo(() => {
    return filteredPayments
      .filter((p) => p.category === 'advance' || p.category === 'kharcha' || p.category === 'travelling')
      .reduce((sum, p) => sum + p.amount, 0);
  }, [filteredPayments]);

  const totalWagesPaid = useMemo(() => {
    return filteredPayments
      .filter((p) => p.category === 'wage')
      .reduce((sum, p) => sum + p.amount, 0);
  }, [filteredPayments]);

  const totalPaidAll = totalAdvancesPaid + totalWagesPaid;
  const netPayableBalance = grossEarnings - totalPaidAll;

  // Site-wise breakdown
  const siteBreakdown = useMemo(() => {
    const siteStatsMap: Record<string, { hajri: number; shifts: number }> = {};
    filteredAttendance.forEach((r) => {
      const sId = r.siteId || 'unassigned';
      const hajriVal = typeof r.hajri === 'number' ? r.hajri : 0;
      if (!siteStatsMap[sId]) siteStatsMap[sId] = { hajri: 0, shifts: 0 };
      siteStatsMap[sId]!.hajri += hajriVal;
      siteStatsMap[sId]!.shifts += 1;
    });

    return Object.entries(siteStatsMap).map(([sId, stat]) => {
      const siteName = siteMap.get(sId) || (sId === 'unassigned' ? 'Headquarters / General Site' : `Site #${sId.slice(0, 6)}`);
      const siteEarnings = Math.round(stat.hajri * dailyRate);
      const pct = totalHajri > 0 ? Math.round((stat.hajri / totalHajri) * 100) : 0;
      return {
        siteId: sId,
        siteName,
        shiftsCount: stat.shifts,
        hajriCount: Number(stat.hajri.toFixed(1)),
        siteEarnings,
        pct,
      };
    }).sort((a, b) => b.hajriCount - a.hajriCount);
  }, [filteredAttendance, siteMap, dailyRate, totalHajri]);

  // Computed Month Name for Attendance Calendar
  const monthName = useMemo(() => {
    const d = new Date(calendarYear, calendarMonth, 1);
    return d.toLocaleString('en-IN', { month: 'long', year: 'numeric' });
  }, [calendarYear, calendarMonth]);

  // Calendar days grid computation
  const calendarDays = useMemo(() => {
    const totalDaysInMonth = new Date(calendarYear, calendarMonth + 1, 0).getDate();
    const firstDayIndex = new Date(calendarYear, calendarMonth, 1).getDay(); // 0 = Sun, 1 = Mon, ...

    // Map of dateStr -> AttendanceRecord[]
    const attendanceMap = new Map<string, AttendanceRecord[]>();
    attendanceRecords.forEach((r) => {
      if (!r.date) return;
      if (!attendanceMap.has(r.date)) {
        attendanceMap.set(r.date, []);
      }
      attendanceMap.get(r.date)!.push(r);
    });

    const days = [];

    // Empty cells before first day
    for (let i = 0; i < firstDayIndex; i++) {
      days.push({
        dayNumber: null,
        dateStr: '',
        records: [] as AttendanceRecord[],
        isPresent: false,
        totalHajri: 0,
        isToday: false,
        isFuture: false,
      });
    }

    const todayStr = getTodayDateString();

    for (let d = 1; d <= totalDaysInMonth; d++) {
      const dateStr = `${calendarYear}-${String(calendarMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const records = attendanceMap.get(dateStr) || [];
      const isPresent = records.length > 0;
      const totalHajri = records.reduce((sum, r) => sum + (typeof r.hajri === 'number' ? r.hajri : 0), 0);
      const isToday = dateStr === todayStr;
      const isFuture = dateStr > todayStr;

      days.push({
        dayNumber: d,
        dateStr,
        records,
        isPresent,
        totalHajri: Number(totalHajri.toFixed(1)),
        isToday,
        isFuture,
      });
    }

    return days;
  }, [calendarYear, calendarMonth, attendanceRecords]);

  // Total present days and hajri in active calendar month
  const calendarMonthStats = useMemo(() => {
    const monthPrefix = `${calendarYear}-${String(calendarMonth + 1).padStart(2, '0')}`;
    const monthRecords = attendanceRecords.filter((r) => r.date && r.date.startsWith(monthPrefix));
    const uniqueDays = new Set(monthRecords.map((r) => r.date)).size;
    const totalHajri = monthRecords.reduce((sum, r) => sum + (typeof r.hajri === 'number' ? r.hajri : 0), 0);
    const totalEarnings = Math.round(totalHajri * dailyRate);
    return { uniqueDays, totalHajri: Number(totalHajri.toFixed(1)), totalEarnings };
  }, [calendarYear, calendarMonth, attendanceRecords, dailyRate]);

  // Selected date record details (if user clicks on a date in the calendar)
  const selectedDateDetails = useMemo(() => {
    if (!selectedCalendarDate) return null;
    const records = attendanceRecords.filter((r) => r.date === selectedCalendarDate);
    const isPresent = records.length > 0;
    const totalHajri = records.reduce((sum, r) => sum + (typeof r.hajri === 'number' ? r.hajri : 0), 0);
    const dayEarnings = Math.round(totalHajri * dailyRate);
    return {
      date: selectedCalendarDate,
      records,
      isPresent,
      totalHajri: Number(totalHajri.toFixed(1)),
      dayEarnings,
    };
  }, [selectedCalendarDate, attendanceRecords, dailyRate]);

  // Displayed attendance logs (filtered if date clicked, or all month logs if matching)
  const displayedAttendance = useMemo(() => {
    if (selectedCalendarDate) {
      return attendanceRecords.filter((r) => r.date === selectedCalendarDate);
    }
    return filteredAttendance;
  }, [selectedCalendarDate, attendanceRecords, filteredAttendance]);

  // Handle Record Advance / Payment
  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(payAmount);
    if (isNaN(amt) || amt <= 0) return;

    const resolvedDate = payDate.trim() || today;

    setPaySubmitting(true);
    try {
      await PaymentLedgerService.recordPayment({
        paidTo: worker.name,
        workerId: worker.id,
        workerName: worker.name,
        workerCode: worker.workerCode,
        workerPhone: worker.phone,
        amount: amt,
        category: payCategory,
        paymentMethod: payMethod,
        paymentDate: resolvedDate,
        paymentTime: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        notes: payNotes || `Manual Entry via Worker Profile: ${payCategory}`,
        recordedBy: 'Admin (Worker 360° Profile)',
      });

      setPayAmount('');
      setPayDate(today);
      setPayNotes('');
      setShowAddPaymentModal(false);
      await loadData();
      if (onWorkerUpdated) onWorkerUpdated();
    } catch (err) {
      console.error('Failed to record advance:', err);
      alert('Failed to record advance payment. Please try again.');
    } finally {
      setPaySubmitting(false);
    }
  };

  // Handle Open & Save Edit Payment Modal inside Worker Profile
  const handleOpenEditPaymentModal = (p: PaymentLedgerEntry) => {
    setEditingPayment(p);
    setEditPayAmount(String(p.amount || ''));
    setEditPayPaidTo(p.paidTo || p.workerName || worker.name || '');
    setEditPayCategory(p.category || 'advance');
    setEditPayMethod(p.paymentMethod || 'gpay');
    setEditPayDate(p.paymentDate || today);
    setEditPayNotes(p.notes || '');
    setEditPayUpiId(p.upiId || '');
  };

  const handleSaveEditPaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPayment) return;

    const amountNum = parseFloat(editPayAmount);
    if (isNaN(amountNum) || amountNum <= 0) {
      alert('Please enter a valid amount greater than 0.');
      return;
    }

    setEditPaySubmitting(true);
    try {
      await PaymentLedgerService.updatePayment(editingPayment.id, {
        amount: amountNum,
        paidTo: editPayPaidTo.trim(),
        workerName: editingPayment.workerId ? editPayPaidTo.trim() : (editingPayment.workerName || editPayPaidTo.trim()),
        category: editPayCategory,
        paymentMethod: editPayMethod,
        paymentDate: editPayDate.trim() || today,
        notes: editPayNotes.trim(),
        upiId: editPayUpiId.trim(),
        isEditedByContractor: true,
      });

      setEditingPayment(null);
      await loadData();
      if (onWorkerUpdated) onWorkerUpdated();
    } catch (err) {
      console.error('Error updating worker payment entry:', err);
      alert('Failed to update payment. Please try again.');
    } finally {
      setEditPaySubmitting(false);
    }
  };

  const activePeriodLabel = useMemo(() => {
    if (periodFilter === 'all') return 'All Time';
    if (periodFilter === 'this_month') return `This Month (${today.slice(0, 7)})`;
    if (periodFilter === 'last_month') {
      const now = new Date();
      const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      return `Last Month (${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')})`;
    }
    if (periodFilter === 'this_week') return 'Last 7 Days';
    return `${customStartDate || 'Start'} to ${customEndDate || today}`;
  }, [periodFilter, customStartDate, customEndDate, today]);

  // Pure Vector PDF Salary & Hajri Slip Generator (No webpage UI elements)
  const handleExportSalarySlipPdf = (mode: 'download' | 'print') => {
    generateWorkerSalarySlipPdf({
      worker,
      periodLabel: activePeriodLabel,
      dailyRate,
      attendanceRecords: filteredAttendance,
      payments: filteredPayments,
      siteMap,
      siteBreakdown,
      totalHajri,
      grossEarnings,
      totalAdvancesPaid,
      totalWagesPaid,
      netPayableBalance,
      mode,
    });
  };

  // 1-Click Download Worker Complete Hisab & Khata Statement as CSV / Excel
  const handleDownloadCsv = () => {
    const periodLabel = periodFilter === 'all'
      ? 'All_Time'
      : periodFilter === 'this_month'
        ? 'This_Month'
        : periodFilter === 'last_month'
          ? 'Last_Month'
          : periodFilter === 'this_week'
            ? 'This_Week'
            : `${customStartDate || 'Start'}_to_${customEndDate || today}`;

    const safeWorkerName = (worker.name || 'Worker').replace(/[^a-zA-Z0-9_-]/g, '_');
    const filename = `${safeWorkerName}_Hisab_Ledger_${periodLabel}_${getTodayDateString()}.csv`;

    const lines: string[] = [];

    // 1. Worker Header Dossier
    lines.push(`"WORKER HISAB & KHATA STATEMENT"`);
    lines.push(`"Worker Name","${(worker.name || '').replace(/"/g, '""')}"`);
    lines.push(`"Worker Code","${(worker.workerCode || 'N/A').replace(/"/g, '""')}"`);
    lines.push(`"Phone","${(worker.phone || 'N/A').replace(/"/g, '""')}"`);
    lines.push(`"Role","${(worker.role || 'General Worker').replace(/"/g, '""')}"`);
    lines.push(`"Daily Wage Rate","₹${dailyRate}/day"`);
    lines.push(`"Statement Period","${periodFilter.toUpperCase()}"`);
    lines.push(`"Generated On","${new Date().toLocaleString('en-IN')}"`);
    lines.push(``);

    // 2. Financial Summary KPI
    lines.push(`"FINANCIAL SUMMARY"`);
    lines.push(`"Total Hajri Units","${totalHajri.toFixed(1)} Hajri"`);
    lines.push(`"Total Gross Wages Earned","₹${grossEarnings}"`);
    lines.push(`"Total Advances / Payments Received","₹${totalPaidAll}"`);
    lines.push(`"Net Balance (Payable / Due)","₹${netPayableBalance}"`);
    lines.push(`"Status","${netPayableBalance > 0 ? 'Payment Due' : netPayableBalance === 0 ? 'Settled' : 'Advance Excess'}"`);
    lines.push(``);

    // 3. Site-Wise Hajri Distribution
    lines.push(`"SITE-WISE HAJRI BREAKDOWN"`);
    lines.push(`"Site Name","Hajri Count","Earnings (₹)","% of Total"`);
    siteBreakdown.forEach((s) => {
      lines.push(`"${s.siteName.replace(/"/g, '""')}","${s.hajriCount} Hajri","₹${s.siteEarnings}","${s.pct}%"`);
    });
    lines.push(``);

    // 4. Detailed Attendance & Hajri Logs
    lines.push(`"DAILY ATTENDANCE & HAJRI LOGS"`);
    lines.push(`"Date","Site","Check-In","Check-Out","Worked Hours","Hajri","Daily Earnings (₹)","Status"`);
    filteredAttendance
      .slice()
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
      .forEach((r) => {
        const sName = siteMap.get(r.siteId) || 'Site';
        const hVal = typeof r.hajri === 'number' ? r.hajri : 0;
        const dayEarn = Math.round(hVal * dailyRate);
        const inTime = formatTime(r.checkInTime, '10:00 AM');
        const outTime = formatTime(r.checkOutTime, '-');
        lines.push(
          `"${r.date}","${sName.replace(/"/g, '""')}","${inTime}","${outTime}","${r.workedHours || '-'}","${hVal} Hajri","₹${dayEarn}","${r.status || 'present'}"`
        );
      });
    lines.push(``);

    // 5. Payment & Advance Ledger History
    lines.push(`"PAYMENTS & ADVANCES HISTORY"`);
    lines.push(`"Date","Time","Category","Payment Method","Amount (₹)","UPI / Payee Details","Notes / Purpose","Recorded By"`);
    filteredPayments
      .slice()
      .sort((a, b) => (b.paymentDate || '').localeCompare(a.paymentDate || ''))
      .forEach((p) => {
        lines.push(
          `"${p.paymentDate}","${p.paymentTime || '-'}","${(p.category || 'advance').toUpperCase()}","${(p.paymentMethod || 'gpay').toUpperCase()}","${p.amount}","${(p.upiId || p.paidTo || '').replace(/"/g, '""')}","${(p.notes || '').replace(/"/g, '""')}","${(p.recordedBy || 'Admin').replace(/"/g, '""')}"`
        );
      });

    const csvContent = '\uFEFF' + lines.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className={isFullPage ? 'w-full' : 'fixed inset-0 z-50 bg-[#0a2540]/35 backdrop-blur-[1px] flex items-center justify-center p-2 sm:p-4 overflow-y-auto'}>
      <div className={isFullPage ? 'w-full space-y-5' : 'max-w-5xl w-full bg-white rounded-lg shadow-lg border border-[#e3e8ee] overflow-hidden my-auto max-h-[95vh] flex flex-col'}>

        {/* 1. HEADER & WORKER IDENTITY */}
        <div className={`bg-[#f7f9fc] text-[#1a1f36] p-5 sm:p-6 relative shrink-0 border-b border-[#e3e8ee] ${isFullPage ? 'rounded-t-lg border border-b border-[#e3e8ee]' : ''}`}>
          {!isFullPage && onClose && (
            <button
              onClick={onClose}
              className="absolute top-4 right-4 p-1.5 rounded-md text-[#697386] hover:text-[#1a1f36] hover:bg-[#e3e8ee]/60 transition-colors"
              title="Close Profile"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              {/* Photo / Avatar */}
              <div className="relative">
                {worker.photoUrl ? (
                  <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-lg overflow-hidden border border-[#e3e8ee] bg-white shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={worker.photoUrl} alt={worker.name} className="w-full h-full object-cover" />
                  </div>
                ) : (
                  <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-lg bg-[#635bff] flex items-center justify-center text-white font-semibold text-xl shrink-0">
                    {worker.name.charAt(0)}
                  </div>
                )}
                <div className={`absolute -bottom-1 -right-1 w-3 h-3 rounded-full border-2 border-[#f7f9fc] ${worker.active ? 'bg-[#00875a]' : 'bg-[#8792a2]'}`} title={worker.active ? 'Active Worker' : 'Inactive'} />
              </div>

              {/* Identity Details */}
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-[18px] sm:text-[20px] font-semibold text-[#1a1f36] tracking-tight">
                    {getWorkerDisplayName(worker)}
                  </h1>
                  <span className="px-2 py-0.5 rounded bg-[#f5f3ff] text-[#635bff] font-mono text-[11.5px] font-medium border border-[#e0dcff]">
                    {worker.workerCode || `#WRK-${worker.id.slice(0, 4)}`}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#eefcf6] text-[#00875a] text-[11.5px] font-medium border border-[#bcead5] tabular-nums">
                    ₹{dailyRate}/day
                  </span>
                </div>

                <p className="text-[12.5px] text-[#4f566b] flex flex-wrap items-center gap-3">
                  <span>{worker.role || 'General Construction Worker'}</span>
                  {worker.phone && (
                    <span className="inline-flex items-center gap-1 text-[#00875a] font-mono text-[12px]">
                      <Phone className="w-3 h-3" />
                      <span>{worker.phone}</span>
                    </span>
                  )}
                </p>

                <div className="pt-1 flex items-center gap-2">
                  {todayRecord ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-[#eefcf6] text-[#00875a] border border-[#bcead5] text-[11.5px] font-medium">
                      <CheckCircle className="w-3.5 h-3.5" />
                      <span>Present Today at {siteMap.get(todayRecord.siteId) || 'Site'} ({typeof todayRecord.hajri === 'number' ? todayRecord.hajri : 0} Hajri)</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-white text-[#697386] border border-[#e3e8ee] text-[11.5px] font-medium">
                      <XCircle className="w-3.5 h-3.5 text-[#8792a2]" />
                      <span>Not Checked-in Today ({today})</span>
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className={`flex flex-wrap items-center gap-2 self-stretch sm:self-auto justify-end ${!isFullPage && onClose ? 'pr-8 sm:pr-8' : ''}`}>
              <button
                onClick={() => {
                  setPayDate(today);
                  setShowAddPaymentModal(true);
                }}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white text-[12.5px] font-medium transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Give Advance / Payment</span>
              </button>

              <button
                onClick={handleDownloadCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white hover:bg-[#f7f9fc] text-[#00875a] text-[12.5px] font-medium border border-[#bcead5] transition-colors"
                title="Download Complete Hisab / Khata Ledger in Excel CSV format"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download CSV</span>
              </button>

              <button
                onClick={() => handleExportSalarySlipPdf('print')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white hover:bg-[#f7f9fc] text-[#3c4257] text-[12.5px] font-medium border border-[#d8dee4] transition-colors"
                title="Open clean PDF Salary & Hajri Slip to print or save (no webpage UI)"
              >
                <Printer className="w-3.5 h-3.5 text-[#697386]" />
                <span>Print PDF</span>
              </button>
            </div>
          </div>
        </div>

        {/* 2. PERIOD FILTER & FINANCIAL KPI METRICS */}
        <div className={`p-4 sm:p-5 bg-white border-b border-[#e3e8ee] shrink-0 space-y-4 ${isFullPage ? 'rounded-lg border border-[#e3e8ee]' : ''}`}>
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <span className="text-[12.5px] font-medium text-[#4f566b] flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-[#635bff]" />
              <span>Khata &amp; Hajri Period:</span>
            </span>

            <div className="flex flex-wrap items-center gap-1.5 p-0.5 rounded-md bg-[#f7f9fc] border border-[#e3e8ee] text-[#4f566b] text-[12px] font-medium">
              {(['all', 'this_month', 'last_month', 'this_week', 'custom'] as const).map((pKey) => (
                <button
                  key={pKey}
                  type="button"
                  onClick={() => setPeriodFilter(pKey)}
                  className={`px-3 py-1 rounded transition-colors ${periodFilter === pKey ? 'bg-white text-[#635bff] border border-[#e3e8ee]' : 'hover:text-[#1a1f36]'}`}
                >
                  {pKey === 'all'
                    ? 'All Time'
                    : pKey === 'this_month'
                      ? 'This Month'
                      : pKey === 'last_month'
                        ? 'Last Month'
                        : pKey === 'this_week'
                          ? 'This Week'
                          : 'Custom Range'}
                </button>
              ))}
            </div>
          </div>

          {periodFilter === 'custom' && (
            <div className="flex flex-wrap items-center gap-3 p-3 bg-[#f7f9fc] rounded-md border border-[#e3e8ee] text-[12.5px] font-medium">
              <span className="text-[#3c4257]">Select Salary Slip Date Range:</span>
              <input
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="px-2.5 py-1 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] tabular-nums"
              />
              <span className="text-[#697386]">to</span>
              <input
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="px-2.5 py-1 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] tabular-nums"
              />
            </div>
          )}

          <div className="grid grid-cols-2 md:grid-cols-4 bg-white rounded-lg border border-[#e3e8ee] divide-y md:divide-y-0 md:divide-x divide-[#e3e8ee]">
            <div className="p-4">
              <div className="flex items-center justify-between text-[#697386] text-[12px] font-medium">
                <span>Total Hajri Days</span>
                <Calendar className="w-4 h-4 text-[#635bff]" />
              </div>
              <div className="mt-1.5 flex items-baseline gap-1.5">
                <span className="text-[20px] font-semibold text-[#1a1f36] tabular-nums">{totalHajri.toFixed(1)}</span>
                <span className="text-[12px] text-[#697386]">Hajri</span>
              </div>
              <p className="mt-0.5 text-[11px] text-[#8792a2]">
                {fullDaysCount} Full • {halfDaysCount} Half • {overtimeCount} OT
              </p>
            </div>

            <div className="p-4">
              <div className="flex items-center justify-between text-[#697386] text-[12px] font-medium">
                <span>Total Salary Earned</span>
                <Award className="w-4 h-4 text-[#635bff]" />
              </div>
              <div className="mt-1.5 flex items-baseline gap-1">
                <span className="text-[20px] font-semibold text-[#635bff] tabular-nums">₹{grossEarnings.toLocaleString('en-IN')}</span>
              </div>
              <p className="mt-0.5 text-[11px] text-[#8792a2]">Rate: ₹{dailyRate}/day</p>
            </div>

            <div className="p-4">
              <div className="flex items-center justify-between text-[#697386] text-[12px] font-medium">
                <span>Total Paid (Advance)</span>
                <ArrowDownLeft className="w-4 h-4 text-[#9c6500]" />
              </div>
              <div className="mt-1.5 flex items-baseline gap-1">
                <span className="text-[20px] font-semibold text-[#1a1f36] tabular-nums">₹{totalPaidAll.toLocaleString('en-IN')}</span>
              </div>
              <p className="mt-0.5 text-[11px] text-[#8792a2]">{filteredPayments.length} Payment Receipts</p>
            </div>

            <div className="p-4">
              <div className="flex items-center justify-between text-[12px] font-medium">
                <span className="text-[#697386]">Net Balance Due</span>
                <DollarSign className={`w-4 h-4 ${netPayableBalance > 0 ? 'text-[#00875a]' : netPayableBalance < 0 ? 'text-[#c53030]' : 'text-[#697386]'}`} />
              </div>
              <div className="mt-1.5 flex items-baseline gap-1">
                <span className={`text-[20px] font-semibold tabular-nums ${netPayableBalance > 0 ? 'text-[#00875a]' : netPayableBalance < 0 ? 'text-[#c53030]' : 'text-[#1a1f36]'}`}>
                  ₹{Math.abs(netPayableBalance).toLocaleString('en-IN')}
                </span>
              </div>
              <p className={`mt-0.5 text-[11px] font-medium ${netPayableBalance > 0 ? 'text-[#00875a]' : netPayableBalance < 0 ? 'text-[#c53030]' : 'text-[#8792a2]'}`}>
                {netPayableBalance > 0
                  ? 'To be paid to worker'
                  : netPayableBalance < 0
                    ? 'Worker has excess advance'
                    : 'Settled & Cleared (₹0)'}
              </p>
            </div>
          </div>
        </div>

        {/* 3. INTERACTIVE TABS & CONTENT */}
        <div className={`border-b border-[#e3e8ee] px-5 sm:px-6 bg-white shrink-0 ${isFullPage ? 'rounded-t-lg border border-b border-[#e3e8ee]' : ''}`}>
          <div className="flex items-center gap-6 text-[13px] font-medium overflow-x-auto">
            <button
              onClick={() => setActiveTab('overview')}
              className={`py-3 border-b-2 transition-colors flex items-center gap-1.5 shrink-0 ${activeTab === 'overview'
                ? 'border-[#635bff] text-[#635bff] font-semibold'
                : 'border-transparent text-[#697386] hover:text-[#1a1f36]'
                }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Overview &amp; Sites ({siteBreakdown.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('payments')}
              className={`py-3 border-b-2 transition-colors flex items-center gap-1.5 shrink-0 ${activeTab === 'payments'
                ? 'border-[#635bff] text-[#635bff] font-semibold'
                : 'border-transparent text-[#697386] hover:text-[#1a1f36]'
                }`}
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>Payments &amp; Advances ({filteredPayments.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('attendance')}
              className={`py-3 border-b-2 transition-colors flex items-center gap-1.5 shrink-0 ${activeTab === 'attendance'
                ? 'border-[#635bff] text-[#635bff] font-semibold'
                : 'border-transparent text-[#697386] hover:text-[#1a1f36]'
                }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Attendance History ({filteredAttendance.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('photos')}
              className={`py-3 border-b-2 transition-colors flex items-center gap-1.5 shrink-0 ${activeTab === 'photos'
                ? 'border-[#635bff] text-[#635bff] font-semibold'
                : 'border-transparent text-[#697386] hover:text-[#1a1f36]'
                }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI Face Vectors ({photos.length})</span>
            </button>
          </div>
        </div>

        {/* Tab Body */}
        <div className={`p-5 sm:p-6 overflow-y-auto flex-1 space-y-5 bg-white ${isFullPage ? 'border-x border-[#e3e8ee]' : ''}`}>
          {loading ? (
            <div className="py-12 text-center text-[13px] text-[#697386]">Loading worker profile intelligence...</div>
          ) : activeTab === 'overview' ? (
            <div className="space-y-5">
              <div>
                <h3 className="text-[14px] font-semibold text-[#1a1f36] mb-0.5 flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-[#635bff]" />
                  <span>Site-Wise Hajri &amp; Earnings Distribution</span>
                </h3>
                <p className="text-[12px] text-[#697386]">
                  Kaun-kaun se construction site par kitni hajri hui hai aur kitna payment banta hai:
                </p>
              </div>

              {siteBreakdown.length === 0 ? (
                <div className="p-8 text-center bg-[#f7f9fc] rounded-lg border border-[#e3e8ee] text-[12.5px] text-[#697386]">
                  No site attendance recorded for this worker in the selected period.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {siteBreakdown.map((s) => (
                    <div key={s.siteId} className="p-4 rounded-lg bg-white border border-[#e3e8ee] hover:border-[#cfd7df] transition-colors space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="text-[13px] font-semibold text-[#1a1f36]">{s.siteName}</h4>
                          <span className="text-[11px] font-medium text-[#635bff]">{s.pct}% of total attendance</span>
                        </div>
                        <span className="px-2 py-0.5 rounded bg-[#f5f3ff] text-[#635bff] text-[11.5px] font-semibold border border-[#e0dcff] tabular-nums">
                          {s.hajriCount} Hajri
                        </span>
                      </div>

                      <div className="w-full bg-[#e3e8ee] rounded-full h-1.5 overflow-hidden">
                        <div className="bg-[#635bff] h-1.5 rounded-full transition-all" style={{ width: `${s.pct}%` }} />
                      </div>

                      <div className="flex items-center justify-between text-[12px] pt-2 border-t border-[#e3e8ee]">
                        <span className="text-[#697386]">Earned at this site:</span>
                        <span className="font-semibold text-[#1a1f36] tabular-nums">₹{s.siteEarnings.toLocaleString('en-IN')}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="p-5 rounded-lg bg-[#f7f9fc] border border-[#e3e8ee] space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-[13px] font-semibold text-[#1a1f36] flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#00875a]" />
                    <span>Worker Payout &amp; Settlement Formula</span>
                  </h4>
                  <span className="text-[11.5px] font-mono text-[#697386]">Period: {periodFilter.toUpperCase()}</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[12.5px] pt-1">
                  <div className="p-3 rounded-md bg-white border border-[#e3e8ee]">
                    <span className="text-[#697386] block text-[11.5px]">1. Total Wages</span>
                    <span className="text-[16px] font-semibold text-[#00875a] tabular-nums block mt-0.5">₹{grossEarnings.toLocaleString('en-IN')}</span>
                    <span className="block text-[11px] text-[#8792a2]">({totalHajri} Hajri × ₹{dailyRate})</span>
                  </div>

                  <div className="p-3 rounded-md bg-white border border-[#e3e8ee]">
                    <span className="text-[#697386] block text-[11.5px]">2. Less Advances Paid</span>
                    <span className="text-[16px] font-semibold text-[#c53030] tabular-nums block mt-0.5">- ₹{totalPaidAll.toLocaleString('en-IN')}</span>
                    <span className="block text-[11px] text-[#8792a2]">({filteredPayments.length} transactions)</span>
                  </div>

                  <div className="p-3 rounded-md bg-white border border-[#e3e8ee]">
                    <span className="text-[#697386] block text-[11.5px]">3. Net Balance</span>
                    <span className="text-[16px] font-semibold text-[#635bff] tabular-nums block mt-0.5">₹{netPayableBalance.toLocaleString('en-IN')}</span>
                    <span className="block text-[11px] text-[#8792a2]">{netPayableBalance > 0 ? 'Payable to Worker' : 'Excess Advance'}</span>
                  </div>
                </div>
              </div>
            </div>
          ) : activeTab === 'payments' ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-[14px] font-semibold text-[#1a1f36] mb-0.5 flex items-center gap-1.5">
                    <Receipt className="w-4 h-4 text-[#635bff]" />
                    <span>Advance &amp; Payment Disbursements</span>
                  </h3>
                  <p className="text-[12px] text-[#697386]">
                    Kab-kab kitne paise kis account ya UPI par diye gaye hain (Full Proof Log):
                  </p>
                </div>

                <button
                  onClick={() => {
                    setPayDate(today);
                    setShowAddPaymentModal(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white font-medium text-[12.5px] transition-colors shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Record Advance</span>
                </button>
              </div>

              {filteredPayments.length === 0 ? (
                <div className="p-10 text-center bg-[#f7f9fc] rounded-lg border border-[#e3e8ee] text-[12.5px] text-[#697386] space-y-2">
                  <CreditCard className="w-7 h-7 text-[#a3acb9] mx-auto" />
                  <p className="font-medium text-[#1a1f36]">No payment receipts or advances logged for this worker.</p>
                  <p className="text-[#8792a2]">Click &quot;Record Advance&quot; or send a WhatsApp payment screenshot.</p>
                </div>
              ) : (
                <div className="divide-y divide-[#e3e8ee] border border-[#e3e8ee] rounded-lg overflow-hidden">
                  {filteredPayments.map((p) => (
                    <div key={p.id} className="p-4 bg-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 hover:bg-[#f7f9fc] transition-colors">
                      <div className="flex items-start gap-3">
                        {p.receiptPhotoUrl ? (
                          <button
                            onClick={() => setPreviewReceiptUrl(p.receiptPhotoUrl || null)}
                            className="w-11 h-11 rounded-md overflow-hidden border border-[#e3e8ee] bg-[#f7f9fc] shrink-0 hover:opacity-90 relative group"
                            title="Click to view full receipt screenshot"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={p.receiptPhotoUrl} alt="Receipt" className="w-full h-full object-cover" />
                            <div className="absolute inset-0 bg-[#1a1f36]/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity">
                              <ExternalLink className="w-3.5 h-3.5" />
                            </div>
                          </button>
                        ) : (
                          <div className="w-11 h-11 rounded-md bg-[#fefaf0] border border-[#f5dfa6] flex items-center justify-center text-[#9c6500] font-semibold text-[13px] shrink-0">
                            ₹
                          </div>
                        )}

                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-[14px] text-[#1a1f36] tabular-nums">
                              ₹{p.amount.toLocaleString('en-IN')}
                            </span>
                            <span className={`px-2 py-0.5 rounded text-[11px] font-medium uppercase border ${p.category === 'advance' || p.category === 'kharcha' || p.category === 'travelling'
                              ? 'bg-[#fefaf0] text-[#9c6500] border-[#f5dfa6]'
                              : 'bg-[#eefcf6] text-[#00875a] border-[#bcead5]'
                              }`}>
                              {p.category}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-[#f7f9fc] text-[#4f566b] text-[11px] font-medium border border-[#e3e8ee]">
                              {(p.paymentMethod || 'gpay').toUpperCase()}
                            </span>
                          </div>

                          <div className="text-[12px] text-[#697386] mt-1 space-y-0.5">
                            {p.paidTo && p.paidTo !== worker.name && (
                              <p className="text-[#3c4257] font-medium">
                                Paid to Account: <span className="text-[#635bff]">{p.paidTo}</span>
                              </p>
                            )}
                            {p.notes && <p className="text-[#4f566b]">&ldquo;{p.notes}&rdquo;</p>}
                            <p className="text-[11px] text-[#8792a2]">Logged via {p.recordedBy || 'WhatsApp AI OCR'}</p>
                          </div>
                        </div>
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between w-full sm:w-auto gap-2 shrink-0">
                        <div className="text-left sm:text-right">
                          <span className="text-[12.5px] font-medium text-[#1a1f36] block tabular-nums">{p.paymentDate}</span>
                          <span className="text-[11px] text-[#8792a2] font-mono block">{p.paymentTime || 'Recorded'}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleOpenEditPaymentModal(p)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#d8dee4] bg-white hover:bg-[#f7f9fc] text-[#3c4257] hover:text-[#635bff] text-[12px] font-medium transition-colors"
                          title="Edit Payment Entry & Amount"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : activeTab === 'attendance' ? (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-[14px] font-semibold text-[#1a1f36] mb-0.5 flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-[#635bff]" />
                    <span>Monthly Attendance Calendar &amp; Verification</span>
                  </h3>
                  <p className="text-[12px] text-[#697386]">
                    Interactive calendar with present dates marked in green • Tap any date to view complete shift logs
                  </p>
                </div>
              </div>

              <div className="max-w-xl mx-auto w-full p-4 sm:p-5 rounded-lg bg-white border border-[#e3e8ee] space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#e3e8ee]">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-md bg-[#f5f3ff] text-[#635bff] border border-[#e0dcff] shrink-0">
                      <CalendarDays className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-[14px] font-semibold text-[#1a1f36] capitalize flex items-center gap-2">
                        <span>{monthName}</span>
                        <span className="px-2 py-0.5 rounded bg-[#eefcf6] text-[#00875a] text-[11px] font-medium border border-[#bcead5]">
                          {calendarMonthStats.uniqueDays} Days Present • {calendarMonthStats.totalHajri} Hajri
                        </span>
                      </h4>
                      <p className="text-[11.5px] text-[#697386]">
                        Monthly Earned: <span className="font-semibold text-[#1a1f36] tabular-nums">₹{calendarMonthStats.totalEarnings.toLocaleString('en-IN')}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 self-end sm:self-auto">
                    <button
                      type="button"
                      onClick={handlePrevMonth}
                      className="p-1.5 rounded-md border border-[#d8dee4] bg-white hover:bg-[#f7f9fc] text-[#4f566b] transition-colors"
                      title="Previous Month"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleGoToCurrentMonth}
                      className="px-2.5 py-1 rounded-md border border-[#d8dee4] bg-white hover:bg-[#f7f9fc] text-[#3c4257] text-[12px] font-medium transition-colors"
                    >
                      This Month
                    </button>
                    <button
                      type="button"
                      onClick={handleNextMonth}
                      className="p-1.5 rounded-md border border-[#d8dee4] bg-white hover:bg-[#f7f9fc] text-[#4f566b] transition-colors"
                      title="Next Month"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="w-full">
                  <div className="grid grid-cols-7 gap-1 sm:gap-2 text-center text-[11px] font-medium text-[#697386] mb-2">
                    <span className="text-[#c53030]">Sun</span>
                    <span>Mon</span>
                    <span>Tue</span>
                    <span>Wed</span>
                    <span>Thu</span>
                    <span>Fri</span>
                    <span>Sat</span>
                  </div>

                  <div className="grid grid-cols-7 gap-y-2 gap-x-1 sm:gap-x-2 place-items-center">
                    {calendarDays.map((cell, idx) => {
                      if (!cell.dayNumber) {
                        return <div key={`empty-${idx}`} className="w-8 h-8 sm:w-9 sm:h-9" />;
                      }

                      const isSelected = selectedCalendarDate === cell.dateStr;

                      return (
                        <button
                          key={cell.dateStr}
                          type="button"
                          onClick={() => setSelectedCalendarDate(selectedCalendarDate === cell.dateStr ? null : cell.dateStr)}
                          className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center text-[12.5px] transition-colors cursor-pointer relative group tabular-nums ${isSelected
                            ? 'ring-2 ring-[#635bff] ring-offset-1 font-semibold z-10 ' + (cell.isPresent ? 'bg-[#eefcf6] border border-[#00875a] text-[#00875a]' : 'bg-[#635bff] text-white')
                            : cell.isPresent
                              ? 'bg-[#eefcf6] border border-[#bcead5] text-[#00875a] font-semibold hover:bg-[#dcf7ec]'
                              : cell.isToday
                                ? 'border border-[#635bff] text-[#635bff] font-semibold hover:bg-[#f5f3ff]'
                                : cell.isFuture
                                  ? 'text-[#a3acb9] hover:bg-[#f7f9fc]'
                                  : 'text-[#3c4257] hover:bg-[#f7f9fc]'
                            }`}
                          title={`${cell.dateStr}${cell.isPresent ? ` • Present (${cell.totalHajri} Hajri)` : ''}`}
                        >
                          <span>{cell.dayNumber}</span>
                          {cell.isToday && !isSelected && (
                            <span className="absolute -bottom-0.5 w-1 h-1 rounded-full bg-[#635bff]" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {selectedDateDetails && (
                  <div className="p-4 rounded-lg bg-[#f7f9fc] text-[#1a1f36] border border-[#e3e8ee] space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h5 className="text-[13.5px] font-semibold text-[#1a1f36]">
                            {new Date(selectedDateDetails.date + 'T00:00:00').toLocaleDateString('en-IN', {
                              weekday: 'long',
                              day: 'numeric',
                              month: 'long',
                              year: 'numeric',
                            })}
                          </h5>
                          <span className={`px-2 py-0.5 rounded text-[11px] font-medium border ${selectedDateDetails.isPresent
                            ? 'bg-[#eefcf6] text-[#00875a] border-[#bcead5]'
                            : 'bg-[#fff5f5] text-[#c53030] border-[#fed7d7]'
                            }`}>
                            {selectedDateDetails.isPresent ? `Present (${selectedDateDetails.totalHajri} Hajri)` : 'Absent / No Log'}
                          </span>
                        </div>
                        <p className="text-[12px] text-[#4f566b] mt-0.5">
                          {selectedDateDetails.isPresent
                            ? `Daily Wages: ₹${selectedDateDetails.dayEarnings.toLocaleString('en-IN')} (${selectedDateDetails.totalHajri} Hajri × ₹${dailyRate})`
                            : 'No attendance was recorded on this date.'}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => setSelectedCalendarDate(null)}
                        className="p-1 rounded-md text-[#697386] hover:text-[#1a1f36] hover:bg-[#e3e8ee]/60 transition-colors"
                        title="Close Inspector"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 pt-2 border-t border-[#e3e8ee] text-[12px]">
                      <div className="lg:col-span-5 space-y-1.5">
                        {selectedDateDetails.records.length > 0 ? (
                          selectedDateDetails.records.map((rec, i) => (
                            <div key={rec.id || i} className="p-2.5 rounded-md bg-white border border-[#e3e8ee] space-y-1 h-full flex flex-col justify-between">
                              <div className="flex items-center justify-between font-medium">
                                <span className="text-[#00875a] flex items-center gap-1">
                                  <MapPin className="w-3.5 h-3.5" />
                                  <span>{siteMap.get(rec.siteId) || 'Site'}</span>
                                </span>
                                <span className="px-2 py-0.5 rounded bg-[#f5f3ff] text-[#635bff] text-[11px] font-mono border border-[#e0dcff]">
                                  {rec.hajri || 1} Hajri ({rec.hajriLabel || 'Shift'})
                                </span>
                              </div>
                              <div className="text-[11.5px] text-[#4f566b] flex items-center gap-3">
                                <span>In: <strong className="text-[#1a1f36]">{formatTime(rec.checkInTime, '09:00 AM')}</strong></span>
                                <span>Out: <strong className="text-[#1a1f36]">{formatTime(rec.checkOutTime, '—')}</strong></span>
                              </div>
                              <div className="text-[11px] text-[#8792a2]">
                                Method: {rec.method === 'face_recognition' ? 'AI Face Match' : (rec.method === 'worker_qr_whatsapp' ? '1-Tap QR' : (rec.method || 'Manual Admin'))}
                              </div>
                            </div>
                          ))
                        ) : (
                          <div className="p-3 rounded-md bg-white border border-[#e3e8ee] text-[#697386] text-[12px] flex items-center justify-center h-full min-h-[90px] text-center">
                            No attendance log recorded for this date yet.
                          </div>
                        )}
                      </div>

                      <div className="lg:col-span-7 p-2.5 rounded-md bg-white border border-[#e3e8ee] space-y-2">
                        <div className="flex items-center justify-between font-medium text-[11.5px] text-[#3c4257]">
                          <span className="flex items-center gap-1">
                            <Sparkles className="w-3.5 h-3.5 text-[#635bff]" />
                            <span>1-Click Register / Overwrite Hajri:</span>
                          </span>
                          {savingAttendance && <span className="text-[#635bff] font-mono">Saving...</span>}
                        </div>

                        <div className="grid grid-cols-4 sm:grid-cols-5 gap-1.5 text-[12px] font-medium">
                          {[
                            { val: 0.5, label: '0.5', title: '0.5 Hajri (Half Day)' },
                            { val: 1.0, label: '1', title: '1.0 Hajri (Full Day)' },
                            { val: 1.5, label: '1.5', title: '1.5 Hajri (Dedhi / OT)' },
                            { val: 2.0, label: '2', title: '2.0 Hajri (Double Shift)' },
                            { val: 2.5, label: '2.5', title: '2.5 Hajri (Dhai Shift)' },
                            { val: 3.0, label: '3', title: '3.0 Hajri (Triple Shift)' },
                            { val: 0.0, label: '0', title: '0 Hajri (Absent)' },
                          ].map((btn) => (
                            <button
                              key={btn.label}
                              type="button"
                              disabled={savingAttendance}
                              onClick={() => handleQuickSaveHajri(btn.val)}
                              className="py-1.5 px-1 rounded bg-[#f7f9fc] hover:bg-[#f5f3ff] hover:text-[#635bff] hover:border-[#635bff] border border-[#d8dee4] text-[#1a1f36] transition-colors flex items-center justify-center cursor-pointer disabled:opacity-50 text-center tabular-nums"
                              title={btn.title}
                            >
                              {btn.label}
                            </button>
                          ))}

                          <div className="col-span-2 sm:col-span-3 flex items-center gap-1">
                            <input
                              type="number"
                              step="0.1"
                              min="0"
                              max="5"
                              placeholder="Manual Hajri"
                              value={quickCustomHajri}
                              onChange={(e) => setQuickCustomHajri(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  const val = parseFloat(quickCustomHajri);
                                  if (!isNaN(val)) handleQuickSaveHajri(val);
                                }
                              }}
                              className="w-full px-2 py-1 rounded bg-white border border-[#d8dee4] text-[#1a1f36] text-[12px] focus:outline-none focus:border-[#635bff] placeholder:text-[#8792a2]"
                            />
                            <button
                              type="button"
                              disabled={savingAttendance || !quickCustomHajri}
                              onClick={() => {
                                const val = parseFloat(quickCustomHajri);
                                if (!isNaN(val)) handleQuickSaveHajri(val);
                              }}
                              className="px-2.5 py-1 rounded bg-[#635bff] hover:bg-[#5469d4] text-white font-medium text-[12px] transition-colors disabled:opacity-40 cursor-pointer whitespace-nowrap"
                            >
                              Save
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>

                    {datePayments.length > 0 && (
                      <div className="pt-2 border-t border-[#e3e8ee] space-y-1.5">
                        <span className="text-[11.5px] font-medium text-[#3c4257] block">Payments Logged on {selectedDateDetails.date}:</span>
                        <div className="flex flex-wrap gap-2 text-[12px]">
                          {datePayments.map((p) => (
                            <div key={p.id} className="px-2.5 py-1 rounded bg-[#fefaf0] text-[#9c6500] border border-[#f5dfa6] flex items-center gap-2">
                              <span className="font-semibold tabular-nums">₹{p.amount.toLocaleString('en-IN')}</span>
                              <span className="text-[10.5px] uppercase opacity-80">({p.category})</span>
                              {p.notes && <span className="text-[11px] opacity-80">&quot;{p.notes}&quot;</span>}
                              <button
                                type="button"
                                onClick={() => handleOpenEditPaymentModal(p)}
                                className="p-0.5 rounded hover:bg-[#f5dfa6]/40 text-[#9c6500] transition-colors"
                                title="Edit Payment Entry"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="pt-2 border-t border-[#e3e8ee] flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditAttendanceMode((prev) => !prev);
                          setAddPaymentDateMode(false);
                          const firstRec = selectedDateDetails.records[0];
                          if (firstRec) {
                            setEditSiteId(firstRec.siteId || sites[0]?.id || '');
                            setEditHajri(typeof firstRec.hajri === 'number' ? firstRec.hajri : 1.0);
                          } else {
                            setEditSiteId(sites[0]?.id || '');
                            setEditHajri(1.0);
                          }
                        }}
                        className="px-3 py-1.5 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white font-medium text-[12px] transition-colors flex items-center gap-1.5"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>{editAttendanceMode ? 'Close Edit Form' : selectedDateDetails.isPresent ? 'Detailed Overwrite Form' : 'Add Attendance Form'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setAddPaymentDateMode((prev) => !prev);
                          setEditAttendanceMode(false);
                        }}
                        className="px-3 py-1.5 rounded-md bg-white hover:bg-[#eefcf6] text-[#00875a] border border-[#bcead5] font-medium text-[12px] transition-colors flex items-center gap-1.5"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{addPaymentDateMode ? 'Close Payment Form' : 'Record Payment for Date'}</span>
                      </button>
                    </div>

                    {editAttendanceMode && (
                      <div className="p-3.5 rounded-md bg-white text-[#1a1f36] border border-[#e3e8ee] space-y-3">
                        <div className="flex items-center justify-between font-semibold text-[12.5px] text-[#1a1f36] border-b border-[#e3e8ee] pb-2">
                          <span>{selectedDateDetails.isPresent ? 'Overwrite Existing Attendance' : 'Add New Attendance'} on {selectedDateDetails.date}</span>
                          <button type="button" onClick={() => setEditAttendanceMode(false)} className="text-[#697386] hover:text-[#1a1f36]">
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[12px]">
                          <div>
                            <label className="font-medium text-[#3c4257] block mb-1">Select Work Site</label>
                            <select
                              value={editSiteId}
                              onChange={(e) => setEditSiteId(e.target.value)}
                              className="w-full px-2.5 py-1.5 rounded-md border border-[#d8dee4] text-[#1a1f36] bg-white focus:outline-none focus:border-[#635bff]"
                            >
                              {sites.map((s) => (
                                <option key={s.id} value={s.id}>{s.name}</option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="font-medium text-[#3c4257] block mb-1">Select Hajri / Shift Status</label>
                            <select
                              value={editHajri}
                              onChange={(e) => setEditHajri(parseFloat(e.target.value))}
                              className="w-full px-2.5 py-1.5 rounded-md border border-[#d8dee4] font-medium text-[#1a1f36] bg-white focus:outline-none focus:border-[#635bff]"
                            >
                              <option value={0}>0.0 Hajri (Absent / Short Shift)</option>
                              <option value={0.5}>0.5 Hajri (Half Day / 4 Hours)</option>
                              <option value={1.0}>1.0 Hajri (Full Day / Normal Shift)</option>
                              <option value={1.5}>1.5 Hajri (Dedhi / Overtime)</option>
                              <option value={2.0}>2.0 Hajri (Double Shift)</option>
                              <option value={2.5}>2.5 Hajri (Dhai Shift)</option>
                              <option value={3.0}>3.0 Hajri (Triple Shift)</option>
                            </select>
                          </div>
                        </div>

                        <div>
                          <label className="font-medium text-[#3c4257] block mb-1">Notes / Admin Overwrite Reason</label>
                          <input
                            type="text"
                            placeholder="e.g. Manual correction, overtime approved by site engineer"
                            value={editNotes}
                            onChange={(e) => setEditNotes(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-md border border-[#d8dee4] text-[12px] text-[#1a1f36] bg-white focus:outline-none focus:border-[#635bff]"
                          />
                        </div>

                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={handleSaveCalendarAttendance}
                            disabled={savingAttendance}
                            className="flex-1 py-1.5 px-3 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white font-medium text-[12px] transition-colors cursor-pointer"
                          >
                            {savingAttendance ? 'Saving Attendance...' : 'Save Attendance Record'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditAttendanceMode(false)}
                            className="px-3 py-1.5 rounded-md border border-[#d8dee4] bg-white hover:bg-[#f7f9fc] text-[#3c4257] font-medium text-[12px]"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    {addPaymentDateMode && (
                      <div className="p-3.5 rounded-md bg-white text-[#1a1f36] border border-[#e3e8ee] space-y-3">
                        <div className="flex items-center justify-between font-semibold text-[12.5px] text-[#1a1f36] border-b border-[#e3e8ee] pb-2">
                          <span>Record Advance / Payment on {selectedDateDetails.date}</span>
                          <button type="button" onClick={() => setAddPaymentDateMode(false)} className="text-[#697386] hover:text-[#1a1f36]">
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[12px]">
                          <div>
                            <label className="font-medium text-[#3c4257] block mb-1">Amount (₹)</label>
                            <input
                              type="number"
                              placeholder="e.g. 500"
                              value={datePayAmount}
                              onChange={(e) => setDatePayAmount(e.target.value)}
                              className="w-full px-2.5 py-1.5 rounded-md border border-[#d8dee4] font-medium text-[#1a1f36] bg-white tabular-nums focus:outline-none focus:border-[#635bff]"
                            />
                          </div>

                          <div>
                            <label className="font-medium text-[#3c4257] block mb-1">Category</label>
                            <select
                              value={datePayCategory}
                              onChange={(e) => setDatePayCategory(e.target.value as any)}
                              className="w-full px-2.5 py-1.5 rounded-md border border-[#d8dee4] text-[#1a1f36] bg-white focus:outline-none focus:border-[#635bff]"
                            >
                              <option value="advance">Advance (Kharche / Cash)</option>
                              <option value="travelling">Travelling</option>
                              <option value="wage">Wage Settlement</option>
                              <option value="kharcha">Kharcha</option>
                            </select>
                          </div>

                          <div>
                            <label className="font-medium text-[#3c4257] block mb-1">Payment Method</label>
                            <select
                              value={datePayMethod}
                              onChange={(e) => setDatePayMethod(e.target.value as any)}
                              className="w-full px-2.5 py-1.5 rounded-md border border-[#d8dee4] text-[#1a1f36] bg-white focus:outline-none focus:border-[#635bff]"
                            >
                              <option value="gpay">GPay</option>
                              <option value="bank_transfer">Banks</option>
                              <option value="cash">Cash</option>
                            </select>
                          </div>
                        </div>

                        <div>
                          <label className="font-medium text-[#3c4257] block mb-1">Notes / Remarks</label>
                          <input
                            type="text"
                            placeholder="e.g. Site advance paid by supervisor"
                            value={datePayNotes}
                            onChange={(e) => setDatePayNotes(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-md border border-[#d8dee4] text-[12px] text-[#1a1f36] bg-white focus:outline-none focus:border-[#635bff]"
                          />
                        </div>

                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={handleSaveCalendarPayment}
                            disabled={savingDatePayment}
                            className="flex-1 py-1.5 px-3 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white font-medium text-[12px] transition-colors cursor-pointer"
                          >
                            {savingDatePayment ? 'Saving Payment...' : 'Save Payment Record'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setAddPaymentDateMode(false)}
                            className="px-3 py-1.5 rounded-md border border-[#d8dee4] bg-white hover:bg-[#f7f9fc] text-[#3c4257] font-medium text-[12px]"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-[13px] font-semibold text-[#1a1f36] flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#635bff]" />
                    <span>Attendance Records List ({displayedAttendance.length})</span>
                  </h4>
                  {selectedCalendarDate && (
                    <button
                      type="button"
                      onClick={() => setSelectedCalendarDate(null)}
                      className="text-[12px] font-medium text-[#635bff] hover:underline"
                    >
                      Showing {selectedCalendarDate} • View All Logs
                    </button>
                  )}
                </div>

                {displayedAttendance.length === 0 ? (
                  <div className="p-8 text-center bg-[#f7f9fc] rounded-lg border border-[#e3e8ee] text-[12.5px] text-[#697386]">
                    No attendance records found for {selectedCalendarDate ? selectedCalendarDate : 'the selected period'}.
                  </div>
                ) : (
                  <div className="divide-y divide-[#e3e8ee] border border-[#e3e8ee] rounded-lg overflow-hidden">
                    {displayedAttendance
                      .slice()
                      .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
                      .map((r) => (
                        <div key={r.id} className="p-4 bg-white flex items-center justify-between gap-4 text-[12.5px] hover:bg-[#f7f9fc] transition-colors">
                          <div className="flex items-center gap-3.5">
                            <div className="p-2 rounded-md bg-[#f5f3ff] text-[#635bff] border border-[#e0dcff] shrink-0">
                              <Clock className="w-4 h-4" />
                            </div>

                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-[#1a1f36] tabular-nums">{r.date}</span>
                                <span className="px-2 py-0.5 rounded bg-[#f5f3ff] text-[#635bff] text-[11px] font-medium border border-[#e0dcff] tabular-nums">
                                  {typeof r.hajri === 'number' ? r.hajri : 0} Hajri
                                </span>
                                <span className="px-2 py-0.5 rounded bg-[#eefcf6] text-[#00875a] text-[11px] font-medium border border-[#bcead5] tabular-nums">
                                  ₹{Math.round((typeof r.hajri === 'number' ? r.hajri : 0) * dailyRate).toLocaleString('en-IN')}
                                </span>
                              </div>
                              <p className="text-[#697386] text-[12px] mt-0.5">
                                Site: <span className="font-medium text-[#1a1f36]">{siteMap.get(r.siteId) || 'Construction Site'}</span>
                              </p>
                              <div className="flex items-center gap-3 text-[11.5px] text-[#4f566b] mt-0.5">
                                <span>In: <strong>{formatTime(r.checkInTime, '10:00 AM')}</strong></span>
                                <span>Out: <strong>{formatTime(r.checkOutTime, '—')}</strong></span>
                                {r.workedHours && <span>({r.workedHours} hrs)</span>}
                              </div>
                              <p className="text-[11px] text-[#8792a2] mt-0.5">
                                Method: {r.method === 'face_recognition' ? 'SFace Neural AI Match' : (r.method === 'worker_qr_whatsapp' ? '1-Tap QR Checkin' : (r.method || 'Manual Log'))}
                              </p>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#eefcf6] text-[#00875a] border border-[#bcead5] font-medium text-[11px]">
                              <CheckCircle className="w-3 h-3" />
                              <span>Present</span>
                            </span>
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <h3 className="text-[14px] font-semibold text-[#1a1f36] mb-0.5 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#635bff]" />
                  <span>SFace Reference Neural AI Face Vectors</span>
                </h3>
                <p className="text-[12px] text-[#697386]">
                  Worker reference photos stored in Supabase &amp; 128D neural vector embeddings in Firestore:
                </p>
              </div>

              {photos.length === 0 ? (
                <div className="p-8 text-center bg-[#f7f9fc] rounded-lg border border-[#e3e8ee] text-[12.5px] text-[#697386] space-y-2">
                  <Camera className="w-7 h-7 text-[#a3acb9] mx-auto" />
                  <p className="font-medium text-[#1a1f36]">No standalone reference photos uploaded yet.</p>
                  <p className="text-[#8792a2]">Use &quot;Photos &amp; AI&quot; on the workers tab to upload reference angles.</p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {photos.map((ph) => (
                    <div key={ph.id} className="rounded-lg overflow-hidden border border-[#e3e8ee] bg-[#f7f9fc] relative group aspect-square">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={ph.photoUrl} alt="Worker Face Angle" className="w-full h-full object-cover" />
                      <div className="absolute inset-0 bg-[#1a1f36]/65 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center text-white text-[12px] font-medium transition-opacity p-2 text-center">
                        <ShieldCheck className="w-5 h-5 text-[#4fd1c5] mb-1" />
                        <span>SFace 128D Vector Active</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* FOOTER STATUS BAR */}
        <div className={`p-4 bg-[#f7f9fc] border-t border-[#e3e8ee] shrink-0 flex flex-col sm:flex-row items-center justify-between gap-3 text-[12px] ${isFullPage ? 'rounded-b-lg border border-[#e3e8ee]' : ''}`}>
          <div className="text-[#697386] text-[11.5px] text-center sm:text-left">
            <span>Worker ID: <code className="font-mono text-[#1a1f36]">{worker.id}</code></span>
            <span className="mx-2">•</span>
            <span>Created: {worker.createdAt && typeof (worker.createdAt as any).toDate === 'function' ? (worker.createdAt as any).toDate().toLocaleDateString('en-IN') : new Date(worker.createdAt ? String(worker.createdAt) : Date.now()).toLocaleDateString('en-IN')}</span>
          </div>

          <div className="flex items-center gap-2">
            {!isFullPage && onClose && (
              <button
                onClick={onClose}
                className="px-4 py-1.5 rounded-md border border-[#d8dee4] bg-white hover:bg-[#f7f9fc] text-[#1a1f36] font-medium text-[12.5px] transition-colors"
              >
                Close Profile
              </button>
            )}
          </div>
        </div>

      </div>

      {/* MODAL: QUICK RECORD ADVANCE / PAYMENT */}
      {showAddPaymentModal && (
        <div className="fixed inset-0 z-50 bg-[#0a2540]/35 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white rounded-lg p-6 shadow-lg border border-[#e3e8ee] space-y-4">
            <div className="flex items-center justify-between border-b border-[#e3e8ee] pb-3">
              <div>
                <h3 className="text-[16px] font-semibold text-[#1a1f36] flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-[#635bff]" />
                  <span>Give Advance / Kharcha</span>
                </h3>
                <p className="text-[12px] text-[#697386]">Directly record payment to {worker.name}&apos;s Khata</p>
              </div>
              <button
                onClick={() => setShowAddPaymentModal(false)}
                className="p-1.5 rounded-md text-[#697386] hover:text-[#1a1f36] hover:bg-[#f7f9fc]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRecordPayment} className="space-y-3.5 text-[12.5px]">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[#3c4257] font-medium block mb-1">Amount (₹) *</label>
                  <input
                    type="number"
                    required
                    placeholder="e.g. 2000"
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-md bg-white border border-[#d8dee4] text-[13.5px] font-medium text-[#1a1f36] tabular-nums focus:outline-none focus:border-[#635bff]"
                  />
                </div>

                <div>
                  <label className="text-[#3c4257] font-medium block mb-1">Payment Date</label>
                  <input
                    type="date"
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] tabular-nums focus:outline-none focus:border-[#635bff]"
                  />
                  <span className="text-[11px] text-[#8792a2] block mt-0.5">Defaults to today ({today}) if empty</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[#3c4257] font-medium block mb-1">Category</label>
                  <select
                    value={payCategory}
                    onChange={(e: any) => setPayCategory(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                  >
                    <option value="advance">Worker Advance (Kharcha)</option>
                    <option value="travelling">Travelling</option>
                    <option value="wage">Final Wage Payout</option>
                  </select>
                </div>

                <div>
                  <label className="text-[#3c4257] font-medium block mb-1">Payment Method</label>
                  <select
                    value={payMethod}
                    onChange={(e: any) => setPayMethod(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                  >
                    <option value="gpay">GPay</option>
                    <option value="bank_transfer">Banks</option>
                    <option value="cash">Cash</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-[#3c4257] font-medium block mb-1">Notes / Remarks</label>
                <input
                  type="text"
                  placeholder="e.g. Paid to worker's wife / Diwali kharcha"
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                />
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={paySubmitting}
                  className="w-full py-2 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white font-medium text-[13px] transition-colors disabled:opacity-50"
                >
                  {paySubmitting ? 'Saving to Khata...' : 'Confirm & Save Advance to Ledger'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDIT PAYMENT ENTRY (MATCHES KHATA / PAYMENTS DIALOG) */}
      {editingPayment && (
        <div className="fixed inset-0 z-50 bg-[#0a2540]/35 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white rounded-lg p-6 shadow-lg border border-[#e3e8ee] space-y-4">
            <div className="flex items-start justify-between border-b border-[#e3e8ee] pb-3">
              <div>
                <h3 className="text-[16px] font-semibold text-[#1a1f36]">
                  Edit Payment Entry &amp; Amount
                </h3>
                <p className="text-[12px] text-[#697386] mt-0.5">
                  Original Payee: <span className="font-medium text-[#1a1f36]">{editingPayment.paidTo || editingPayment.workerName}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingPayment(null)}
                className="p-1.5 rounded-md text-[#697386] hover:text-[#1a1f36] hover:bg-[#f7f9fc]"
              >
                <X className="w-4 h-4" />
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
                  value={editPayAmount}
                  onChange={(e) => setEditPayAmount(e.target.value)}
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
                  value={editPayPaidTo}
                  onChange={(e) => setEditPayPaidTo(e.target.value)}
                  className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-[12.5px] text-[#3c4257] block mb-1">Payment Category *</label>
                  <select
                    value={editPayCategory}
                    onChange={(e) => setEditPayCategory(e.target.value as PaymentCategory)}
                    className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                  >
                    <option value="advance">Worker Advance / Kharcha</option>
                    <option value="travelling">Travelling</option>
                    <option value="wage">Wage Settlement</option>
                    <option value="kharcha">Kharcha</option>
                    <option value="vendor">Vendor / Supplier</option>
                    <option value="material">Material Expense</option>
                    <option value="equipment">Machinery Rental</option>
                    <option value="other">Site Expense / Other</option>
                  </select>
                </div>

                <div>
                  <label className="font-medium text-[12.5px] text-[#3c4257] block mb-1">Payment Method *</label>
                  <select
                    value={editPayMethod}
                    onChange={(e) => setEditPayMethod(e.target.value as PaymentMethod)}
                    className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                  >
                    <option value="gpay">GPay</option>
                    <option value="bank_transfer">Banks</option>
                    <option value="cash">Cash</option>
                    <option value="phonepe">PhonePe</option>
                    <option value="paytm">Paytm</option>
                    <option value="upi">UPI</option>
                    <option value="razorpayx">RazorpayX</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-[12.5px] text-[#3c4257] block mb-1">Payment Date *</label>
                  <input
                    type="date"
                    required
                    value={editPayDate}
                    onChange={(e) => setEditPayDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                  />
                </div>

                <div>
                  <label className="font-medium text-[12.5px] text-[#3c4257] block mb-1">UPI / Ref ID</label>
                  <input
                    type="text"
                    value={editPayUpiId}
                    onChange={(e) => setEditPayUpiId(e.target.value)}
                    placeholder="e.g. UPI-984021"
                    className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] font-mono text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                  />
                </div>
              </div>

              <div>
                <label className="font-medium text-[12.5px] text-[#3c4257] block mb-1">Notes / Remarks</label>
                <input
                  type="text"
                  value={editPayNotes}
                  onChange={(e) => setEditPayNotes(e.target.value)}
                  placeholder="e.g. Corrected amount sent via WhatsApp"
                  className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#e3e8ee]">
                <button
                  type="button"
                  onClick={() => setEditingPayment(null)}
                  className="px-3.5 py-1.5 rounded-md border border-[#d8dee4] bg-white hover:bg-[#f7f9fc] text-[12.5px] font-medium text-[#3c4257]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editPaySubmitting}
                  className="px-4 py-1.5 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white text-[12.5px] font-medium transition-colors disabled:opacity-50"
                >
                  {editPaySubmitting ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: RECEIPT SCREENSHOT ZOOM */}
      {previewReceiptUrl && (
        <div className="fixed inset-0 z-50 bg-[#0a2540]/60 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="max-w-lg w-full bg-white rounded-lg p-4 shadow-lg border border-[#e3e8ee] space-y-3">
            <div className="flex items-center justify-between border-b border-[#e3e8ee] pb-2">
              <span className="text-[13px] font-semibold text-[#1a1f36]">Payment Screenshot Proof</span>
              <button
                onClick={() => setPreviewReceiptUrl(null)}
                className="p-1 rounded-md text-[#697386] hover:text-[#1a1f36] hover:bg-[#f7f9fc]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="rounded-md overflow-hidden max-h-[70vh] bg-[#f7f9fc] border border-[#e3e8ee] flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={previewReceiptUrl} alt="Receipt Screenshot" className="max-h-[70vh] object-contain w-full" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
