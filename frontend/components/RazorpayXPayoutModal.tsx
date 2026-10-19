'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Zap,
  Shield,
  Lock,
  CheckCircle2,
  AlertCircle,
  Users,
  Wallet,
  ArrowRight,
  Plus,
  Trash2,
  RefreshCw,
  X,
  CreditCard,
  Smartphone,
  Info,
  Clock,
  AlertTriangle,
  Search,
  Check,
} from 'lucide-react';
import { RazorpayXService } from '@/services/razorpayx.service';
import type { Worker } from '@/types/worker';
import type { WorkerKhataSummary } from '@/services/payment-ledger.service';
import type {
  PayoutBatchItem,
  PayoutBatch,
  RazorpayXConfigStatus,
  RazorpayXAccountType,
  RazorpayXBatchExecuteResponse,
} from '@/types/razorpayx';

interface RazorpayXPayoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  workers: Worker[];
  summaries?: WorkerKhataSummary[];
  preselectedWorker?: Worker | null;
  onPayoutCompleted?: () => void;
}

export default function RazorpayXPayoutModal({
  isOpen,
  onClose,
  workers,
  summaries = [],
  preselectedWorker = null,
  onPayoutCompleted,
}: RazorpayXPayoutModalProps) {
  // Modal active tab
  const [activeTab, setActiveTab] = useState<'create_batch' | 'review_execute' | 'batch_history' | 'directory' | 'sandbox'>('create_batch');

  // Gateway Config Status
  const [configStatus, setConfigStatus] = useState<RazorpayXConfigStatus>({
    isLiveConfigured: false,
    isSimulation: true,
    accountNumber: 'SIM-ACC-789012',
    balance: 500000,
    currency: 'INR',
    canExecuteLive: false,
    environmentMessage: 'Simulation Sandbox Mode active.',
  });
  const [loadingConfig, setLoadingConfig] = useState<boolean>(true);

  // Batch Items in Current Draft
  const [batchTitle, setBatchTitle] = useState<string>(`Batch Payout - ${new Date().toLocaleDateString('en-IN')}`);
  const [batchItems, setBatchItems] = useState<PayoutBatchItem[]>([]);
  const [filterDueOnly, setFilterDueOnly] = useState<boolean>(false);
  const [searchDirectory, setSearchDirectory] = useState<string>('');

  // Ad-hoc Unregistered Worker Form State
  const [adhocName, setAdhocName] = useState<string>('');
  const [adhocPhone, setAdhocPhone] = useState<string>('');
  const [adhocAccountType, setAdhocAccountType] = useState<RazorpayXAccountType>('vpa');
  const [adhocUpi, setAdhocUpi] = useState<string>('');
  const [adhocBankAcc, setAdhocBankAcc] = useState<string>('');
  const [adhocIfsc, setAdhocIfsc] = useState<string>('');
  const [adhocAmount, setAdhocAmount] = useState<string>('');
  const [adhocCategory, setAdhocCategory] = useState<'wage' | 'advance' | 'kharcha' | 'bonus'>('wage');
  const [adhocNotes, setAdhocNotes] = useState<string>('');
  const [adhocError, setAdhocError] = useState<string | null>(null);

  // Batch Execution State
  const [executing, setExecuting] = useState<boolean>(false);
  const [executionProgress, setExecutionProgress] = useState<{ current: number; total: number }>({ current: 0, total: 0 });
  const [executionResult, setExecutionResult] = useState<RazorpayXBatchExecuteResponse | null>(null);
  const [executionError, setExecutionError] = useState<string | null>(null);

  // Historical Batches
  const [batchesHistory, setBatchesHistory] = useState<PayoutBatch[]>([]);
  const [loadingBatches, setLoadingBatches] = useState<boolean>(false);

  // Load gateway config
  const refreshStatus = useCallback(async () => {
    setLoadingConfig(true);
    try {
      const status = await RazorpayXService.getStatus();
      setConfigStatus(status);
    } catch (e) {
      console.warn('Failed to load RazorpayX status:', e);
    } finally {
      setLoadingConfig(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      refreshStatus();
      loadHistory();
    }
  }, [isOpen, refreshStatus]);

  // Load past batches
  const loadHistory = async () => {
    setLoadingBatches(true);
    try {
      const list = await RazorpayXService.getBatches();
      setBatchesHistory(list);
    } catch (e) {
      console.warn('Failed to fetch batches:', e);
    } finally {
      setLoadingBatches(false);
    }
  };

  // If preselected worker is passed, initialize batch with this worker
  useEffect(() => {
    if (preselectedWorker && isOpen) {
      const workerSummary = summaries.find((s) => s.workerId === preselectedWorker.id);
      const netBalance = workerSummary?.netPayableBalance && workerSummary.netPayableBalance > 0
        ? workerSummary.netPayableBalance
        : 500;

      const initialItem: PayoutBatchItem = {
        id: `item_${Date.now()}_${preselectedWorker.id}`,
        recipientId: preselectedWorker.id,
        recipientType: 'registered_worker',
        recipientName: preselectedWorker.name,
        recipientPhone: preselectedWorker.phone || '',
        workerCode: preselectedWorker.workerCode,
        accountType: preselectedWorker.payoutDetails?.accountType || 'vpa',
        vpaAddress: preselectedWorker.payoutDetails?.vpaAddress || preselectedWorker.upiId || (preselectedWorker.phone ? `${preselectedWorker.phone}@upi` : ''),
        bankAccountNumber: preselectedWorker.payoutDetails?.bankAccountNumber || '',
        bankIfsc: preselectedWorker.payoutDetails?.bankIfsc || '',
        bankAccountName: preselectedWorker.payoutDetails?.bankAccountName || preselectedWorker.name,
        amount: netBalance,
        category: 'wage',
        notes: `Hajri payout for ${preselectedWorker.name}`,
        status: 'pending',
        idempotencyKey: RazorpayXService.generateIdempotencyKey(`wrk_${preselectedWorker.id}`),
      };

      setBatchItems([initialItem]);
    }
  }, [preselectedWorker, summaries, isOpen]);

  // Compute Khata balance map
  const workerKhataMap = useMemo(() => {
    const map = new Map<string, WorkerKhataSummary>();
    for (const s of summaries) {
      map.set(s.workerId, s);
    }
    return map;
  }, [summaries]);

  // Quick Add Registered Worker to Batch
  const toggleWorkerInBatch = (worker: Worker) => {
    const existingIndex = batchItems.findIndex((item) => item.recipientId === worker.id);
    if (existingIndex >= 0) {
      // Remove
      setBatchItems(batchItems.filter((_, idx) => idx !== existingIndex));
    } else {
      // Add
      const summary = workerKhataMap.get(worker.id);
      const defaultAmount = summary && summary.netPayableBalance > 0 ? summary.netPayableBalance : 500;
      const defaultUpi = worker.payoutDetails?.vpaAddress || worker.upiId || (worker.phone ? `${worker.phone.replace(/[^0-9]/g, '').slice(-10)}@upi` : '');

      const newItem: PayoutBatchItem = {
        id: `item_${Date.now()}_${worker.id}`,
        recipientId: worker.id,
        recipientType: 'registered_worker',
        recipientName: worker.name,
        recipientPhone: worker.phone || '',
        workerCode: worker.workerCode,
        accountType: worker.payoutDetails?.accountType || 'vpa',
        vpaAddress: defaultUpi,
        bankAccountNumber: worker.payoutDetails?.bankAccountNumber || '',
        bankIfsc: worker.payoutDetails?.bankIfsc || '',
        bankAccountName: worker.payoutDetails?.bankAccountName || worker.name,
        amount: defaultAmount,
        category: 'wage',
        notes: '',
        status: 'pending',
        idempotencyKey: RazorpayXService.generateIdempotencyKey(`wrk_${worker.id}`),
      };

      setBatchItems([...batchItems, newItem]);
    }
  };

  // Add All Workers with positive due balance
  const handleSelectAllDueWorkers = () => {
    const newItems: PayoutBatchItem[] = [...batchItems];
    for (const worker of workers) {
      const summary = workerKhataMap.get(worker.id);
      if (summary && summary.netPayableBalance > 0) {
        const alreadyIn = newItems.some((item) => item.recipientId === worker.id);
        if (!alreadyIn) {
          const defaultUpi = worker.payoutDetails?.vpaAddress || worker.upiId || (worker.phone ? `${worker.phone.replace(/[^0-9]/g, '').slice(-10)}@upi` : '');
          newItems.push({
            id: `item_${Date.now()}_${worker.id}`,
            recipientId: worker.id,
            recipientType: 'registered_worker',
            recipientName: worker.name,
            recipientPhone: worker.phone || '',
            workerCode: worker.workerCode,
            accountType: worker.payoutDetails?.accountType || 'vpa',
            vpaAddress: defaultUpi,
            bankAccountNumber: worker.payoutDetails?.bankAccountNumber || '',
            bankIfsc: worker.payoutDetails?.bankIfsc || '',
            bankAccountName: worker.payoutDetails?.bankAccountName || worker.name,
            amount: summary.netPayableBalance,
            category: 'wage',
            notes: `Hajri payout for ${worker.name}`,
            status: 'pending',
            idempotencyKey: RazorpayXService.generateIdempotencyKey(`wrk_${worker.id}`),
          });
        }
      }
    }
    setBatchItems(newItems);
  };

  // Handle Add Ad-hoc Unregistered Worker
  const handleAddAdhocRecipient = (e: React.FormEvent) => {
    e.preventDefault();
    setAdhocError(null);

    const name = adhocName.trim();
    if (!name) {
      setAdhocError('Please enter recipient name');
      return;
    }

    const amt = parseFloat(adhocAmount);
    if (isNaN(amt) || amt <= 0) {
      setAdhocError('Please enter a valid amount greater than ₹0');
      return;
    }

    if (adhocAccountType === 'vpa') {
      const upi = adhocUpi.trim();
      if (!upi || !upi.includes('@')) {
        setAdhocError('Please enter a valid UPI ID (e.g. mobile@paytm or name@oksbi)');
        return;
      }
    } else {
      if (!adhocBankAcc.trim() || adhocBankAcc.trim().length < 8) {
        setAdhocError('Please enter a valid bank account number (min 8 digits)');
        return;
      }
      if (!adhocIfsc.trim() || adhocIfsc.trim().length !== 11) {
        setAdhocError('Please enter a valid 11-digit IFSC code (e.g. SBIN0001234)');
        return;
      }
    }

    const newItem: PayoutBatchItem = {
      id: `adhoc_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      recipientType: 'adhoc_worker',
      recipientName: name,
      recipientPhone: adhocPhone.trim(),
      accountType: adhocAccountType,
      vpaAddress: adhocAccountType === 'vpa' ? adhocUpi.trim() : undefined,
      bankAccountNumber: adhocAccountType === 'bank_account' ? adhocBankAcc.trim() : undefined,
      bankIfsc: adhocAccountType === 'bank_account' ? adhocIfsc.trim().toUpperCase() : undefined,
      bankAccountName: name,
      amount: amt,
      category: adhocCategory,
      notes: adhocNotes.trim() ? `[Adhoc] ${adhocNotes.trim()}` : '[Adhoc Unregistered Recipient]',
      status: 'pending',
      idempotencyKey: RazorpayXService.generateIdempotencyKey('adhoc'),
    };

    setBatchItems([...batchItems, newItem]);

    // Reset adhoc form
    setAdhocName('');
    setAdhocPhone('');
    setAdhocUpi('');
    setAdhocBankAcc('');
    setAdhocIfsc('');
    setAdhocAmount('');
    setAdhocNotes('');
  };

  // Update Item Amount or Account inline
  const updateBatchItem = (id: string, updates: Partial<PayoutBatchItem>) => {
    setBatchItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...updates } : item))
    );
  };

  // Remove Item
  const removeItem = (id: string) => {
    setBatchItems((prev) => prev.filter((item) => item.id !== id));
  };

  // Totals
  const totalBatchAmount = useMemo(() => {
    return batchItems.reduce((sum, item) => sum + (item.amount || 0), 0);
  }, [batchItems]);

  const upiCount = useMemo(() => {
    return batchItems.filter((i) => i.accountType === 'vpa').length;
  }, [batchItems]);

  const bankCount = useMemo(() => {
    return batchItems.filter((i) => i.accountType === 'bank_account').length;
  }, [batchItems]);

  // Execute Batch
  const handleAuthorizeBatch = async () => {
    if (batchItems.length === 0) return;
    setExecuting(true);
    setExecutionError(null);
    setExecutionResult(null);

    const batchId = `batch_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const idempotencyKey = RazorpayXService.generateIdempotencyKey(`batch_${batchId}`);

    try {
      setExecutionProgress({ current: 0, total: batchItems.length });

      const response = await RazorpayXService.executeBatch({
        batchId,
        idempotencyKey,
        items: batchItems,
        title: batchTitle,
        adminEmail: 'Admin Owner',
      });

      setExecutionResult(response);
      setExecutionProgress({ current: response.processedCount, total: batchItems.length });

      // Refresh balance and notify parent
      await refreshStatus();
      await loadHistory();
      if (onPayoutCompleted) {
        onPayoutCompleted();
      }
    } catch (err: unknown) {
      console.error('Batch payout execution error:', err);
      const msg = err instanceof Error ? err.message : 'Failed to dispatch batch payout. Please try again.';
      setExecutionError(msg);
    } finally {
      setExecuting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-900/80 backdrop-blur-sm overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden my-auto">
        {/* 1. Header with RazorpayX Branding & Live/Simulation Badge */}
        <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-blue-950 text-white px-6 py-5 shrink-0 flex flex-wrap items-center justify-between gap-4 border-b border-indigo-900/50">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center shadow-lg shadow-blue-500/30 text-white">
              <Zap className="w-6 h-6 fill-current" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-black tracking-tight flex items-center gap-2">
                  Razorpay<span className="text-blue-400">X</span> Payout Hub
                </h2>
                {configStatus.isSimulation ? (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center gap-1 shadow-sm">
                    <Shield className="w-3 h-3 text-amber-400" />
                    Simulation Sandbox
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center gap-1 shadow-sm">
                    <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                    Live RazorpayX
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-300 font-medium">
                Instant bulk payouts to 100+ registered &amp; unregistered workers via UPI &amp; Bank IMPS
              </p>
            </div>
          </div>

          {/* Account Balance & Info Pill */}
          <div className="flex items-center gap-3">
            <div className="bg-white/10 backdrop-blur-md rounded-xl px-4 py-2 border border-white/10 text-right">
              <div className="text-[10px] uppercase font-bold text-slate-300 tracking-wider">
                {configStatus.isSimulation ? 'Simulated Sandbox Balance' : 'RazorpayX Available Balance'}
              </div>
              <div className="text-lg font-black text-emerald-400 tracking-tight flex items-center justify-end gap-1">
                ₹{configStatus.balance.toLocaleString('en-IN')}
                <button
                  onClick={refreshStatus}
                  title="Refresh balance"
                  className="p-1 hover:bg-white/10 rounded-lg text-slate-400 hover:text-white transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingConfig ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-xl transition-colors"
              aria-label="Close modal"
            >
              <X className="w-6 h-6" />
            </button>
          </div>
        </div>

        {/* 2. Navigation Tabs */}
        <div className="bg-slate-50 border-b border-slate-200 px-6 py-2 flex items-center justify-between shrink-0 overflow-x-auto">
          <div className="flex items-center space-x-2">
            <button
              onClick={() => setActiveTab('create_batch')}
              className={`px-4 py-2 text-xs font-bold rounded-lg flex items-center gap-2 transition-all ${
                activeTab === 'create_batch'
                  ? 'bg-blue-600 text-white shadow-sm shadow-blue-500/20'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
              }`}
            >
              <Zap className="w-4 h-4" />
              <span>Create Batch ({batchItems.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('review_execute')}
              disabled={batchItems.length === 0}
              className={`px-4 py-2 text-xs font-bold rounded-lg flex items-center gap-2 transition-all ${
                batchItems.length === 0
                  ? 'opacity-50 cursor-not-allowed text-slate-400'
                  : activeTab === 'review_execute'
                  ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-500/20'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
              }`}
            >
              <Lock className="w-4 h-4" />
              <span>Review &amp; Authorize</span>
            </button>

            <button
              onClick={() => setActiveTab('batch_history')}
              className={`px-4 py-2 text-xs font-bold rounded-lg flex items-center gap-2 transition-all ${
                activeTab === 'batch_history'
                  ? 'bg-slate-800 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
              }`}
            >
              <Clock className="w-4 h-4" />
              <span>Batch Audit History ({batchesHistory.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('sandbox')}
              className={`px-4 py-2 text-xs font-bold rounded-lg flex items-center gap-2 transition-all ${
                activeTab === 'sandbox'
                  ? 'bg-amber-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
              }`}
            >
              <Shield className="w-4 h-4" />
              <span>Setup &amp; Sandbox Guide</span>
            </button>
          </div>

          <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500">
            <Lock className="w-3.5 h-3.5 text-emerald-600" />
            <span className="font-semibold text-slate-700">Idempotency &amp; Race-Condition Guard Active</span>
          </div>
        </div>

        {/* 3. Main Content Body */}
        <div className="flex-1 overflow-y-auto p-6 bg-slate-100/50">
          {/* TAB 1: CREATE BATCH */}
          {activeTab === 'create_batch' && (
            <div className="space-y-6">
              {/* Batch Title and Controls */}
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
                <div className="flex-1 min-w-[280px]">
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Batch Reference / Description
                  </label>
                  <input
                    type="text"
                    value={batchTitle}
                    onChange={(e) => setBatchTitle(e.target.value)}
                    placeholder="e.g. Weekly Labour Advance Payout (Site A)"
                    className="w-full text-sm font-semibold px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSelectAllDueWorkers}
                    className="px-3.5 py-2 text-xs font-bold bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-lg border border-blue-200 flex items-center gap-1.5 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Select All Workers with Due Balance ({summaries.filter(s => s.netPayableBalance > 0).length})</span>
                  </button>

                  {batchItems.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setBatchItems([])}
                      className="px-3 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 rounded-lg border border-rose-200 transition-colors"
                    >
                      Clear Batch
                    </button>
                  )}
                </div>
              </div>

              {/* Grid: Left Column: Registered Workers Picker, Right Column: Ad-hoc Recipient Form */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Registered Workers Selector (7 cols) */}
                <div className="lg:col-span-7 bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                        <Users className="w-4 h-4 text-blue-600" />
                        <span>Registered Workers Directory ({workers.length})</span>
                      </h3>
                      <p className="text-xs text-slate-500">
                        Click checkbox to add worker. Pre-populates attendance hajri balance.
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <label className="text-xs font-semibold text-slate-600 flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={filterDueOnly}
                          onChange={(e) => setFilterDueOnly(e.target.checked)}
                          className="rounded text-blue-600 focus:ring-blue-500"
                        />
                        <span>Due Only (&gt;₹0)</span>
                      </label>
                    </div>
                  </div>

                  {/* Search Bar */}
                  <div className="relative">
                    <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                    <input
                      type="text"
                      value={searchDirectory}
                      onChange={(e) => setSearchDirectory(e.target.value)}
                      placeholder="Search worker by name, code or phone..."
                      className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  {/* Workers List */}
                  <div className="max-h-[360px] overflow-y-auto space-y-2 pr-1 divide-y divide-slate-100">
                    {workers
                      .filter((w) => {
                        if (searchDirectory) {
                          const q = searchDirectory.toLowerCase();
                          const matches =
                            (w.name || '').toLowerCase().includes(q) ||
                            (w.workerCode || '').toLowerCase().includes(q) ||
                            (w.phone || '').includes(q);
                          if (!matches) return false;
                        }
                        if (filterDueOnly) {
                          const s = workerKhataMap.get(w.id);
                          return (s?.netPayableBalance || 0) > 0;
                        }
                        return true;
                      })
                      .map((worker) => {
                        const isSelected = batchItems.some((item) => item.recipientId === worker.id);
                        const summary = workerKhataMap.get(worker.id);
                        const dueBalance = summary?.netPayableBalance || 0;

                        return (
                          <div
                            key={worker.id}
                            onClick={() => toggleWorkerInBatch(worker)}
                            className={`p-3 rounded-xl border flex items-center justify-between gap-3 cursor-pointer transition-all ${
                              isSelected
                                ? 'bg-blue-50/70 border-blue-400 ring-1 ring-blue-400'
                                : 'bg-slate-50/50 hover:bg-slate-100 border-slate-200'
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => {}} // handled by parent div click
                                className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                              />
                              <div>
                                <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                                  <span>{worker.name}</span>
                                  {worker.workerCode && (
                                    <span className="text-[10px] font-mono px-1.5 py-0.2 bg-slate-200 text-slate-700 rounded font-semibold">
                                      {worker.workerCode}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-500 font-mono flex items-center gap-2">
                                  <span>{worker.phone || 'No phone'}</span>
                                  <span>•</span>
                                  <span className="text-slate-600">
                                    {worker.payoutDetails?.vpaAddress || worker.upiId || 'Direct UPI'}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <div className="text-[10px] uppercase font-bold text-slate-500">Hajri Due</div>
                              <div
                                className={`text-xs font-black ${
                                  dueBalance > 0 ? 'text-blue-700' : 'text-slate-500'
                                }`}
                              >
                                ₹{dueBalance.toLocaleString('en-IN')}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>

                {/* Ad-hoc Unregistered Worker Quick Add (5 cols) */}
                <div className="lg:col-span-5 bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <Plus className="w-4 h-4 text-emerald-600" />
                      <span>Add Ad-hoc / Unregistered Person</span>
                    </h3>
                    <p className="text-xs text-slate-500">
                      Send to any temporary worker, mistri or driver by UPI or Bank
                    </p>
                  </div>

                  {adhocError && (
                    <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2 font-medium">
                      <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                      <span>{adhocError}</span>
                    </div>
                  )}

                  <form onSubmit={handleAddAdhocRecipient} className="space-y-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                        Full Name *
                      </label>
                      <input
                        type="text"
                        value={adhocName}
                        onChange={(e) => setAdhocName(e.target.value)}
                        placeholder="e.g. Ramesh Mistri"
                        className="w-full text-xs font-medium px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                          Mobile Number
                        </label>
                        <input
                          type="tel"
                          value={adhocPhone}
                          onChange={(e) => setAdhocPhone(e.target.value)}
                          placeholder="9876543210"
                          className="w-full text-xs font-medium px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                          Amount (₹) *
                        </label>
                        <input
                          type="number"
                          value={adhocAmount}
                          onChange={(e) => setAdhocAmount(e.target.value)}
                          placeholder="500"
                          className="w-full text-xs font-black text-slate-900 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    </div>

                    {/* Account Type Selector */}
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                        Transfer Mode
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setAdhocAccountType('vpa')}
                          className={`py-1.5 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 border transition-all ${
                            adhocAccountType === 'vpa'
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-slate-50 text-slate-700 border-slate-200'
                          }`}
                        >
                          <Smartphone className="w-3.5 h-3.5" />
                          <span>UPI ID / Phone</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setAdhocAccountType('bank_account')}
                          className={`py-1.5 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 border transition-all ${
                            adhocAccountType === 'bank_account'
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-slate-50 text-slate-700 border-slate-200'
                          }`}
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          <span>Bank A/C + IFSC</span>
                        </button>
                      </div>
                    </div>

                    {adhocAccountType === 'vpa' ? (
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                          UPI ID / UPI Mobile *
                        </label>
                        <input
                          type="text"
                          value={adhocUpi}
                          onChange={(e) => setAdhocUpi(e.target.value)}
                          placeholder="9876543210@paytm or worker@oksbi"
                          className="w-full text-xs font-mono px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                            Bank Account Number *
                          </label>
                          <input
                            type="text"
                            value={adhocBankAcc}
                            onChange={(e) => setAdhocBankAcc(e.target.value)}
                            placeholder="e.g. 5010023491823"
                            className="w-full text-xs font-mono px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                            IFSC Code (11 Digits) *
                          </label>
                          <input
                            type="text"
                            value={adhocIfsc}
                            onChange={(e) => setAdhocIfsc(e.target.value.toUpperCase())}
                            placeholder="SBIN0001234"
                            maxLength={11}
                            className="w-full text-xs font-mono uppercase px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                          Category
                        </label>
                        <select
                          value={adhocCategory}
                          onChange={(e) => setAdhocCategory(e.target.value as 'wage' | 'advance' | 'kharcha' | 'bonus')}
                          className="w-full text-xs font-semibold px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        >
                          <option value="wage">Wage (Mazdoori)</option>
                          <option value="advance">Advance</option>
                          <option value="kharcha">Kharcha / Food</option>
                          <option value="bonus">Bonus</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                          Remarks / Note
                        </label>
                        <input
                          type="text"
                          value={adhocNotes}
                          onChange={(e) => setAdhocNotes(e.target.value)}
                          placeholder="e.g. Plumber overtime"
                          className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-2 shadow-sm transition-colors"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add This Person to Batch</span>
                    </button>
                  </form>
                </div>
              </div>

              {/* Current Batch Table */}
              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <Wallet className="w-4 h-4 text-indigo-600" />
                      <span>Current Batch Payment Items ({batchItems.length})</span>
                    </h3>
                    <p className="text-xs text-slate-500">
                      Review and adjust payout amounts or recipient accounts prior to authorization
                    </p>
                  </div>

                  {batchItems.length > 0 && (
                    <div className="flex items-center gap-4 text-xs font-bold">
                      <div className="bg-slate-100 px-3 py-1.5 rounded-lg text-slate-700">
                        {upiCount} UPI • {bankCount} Bank IMPS
                      </div>
                      <div className="bg-emerald-50 px-3 py-1.5 rounded-lg text-emerald-800 border border-emerald-200">
                        Total: ₹{totalBatchAmount.toLocaleString('en-IN')}
                      </div>
                    </div>
                  )}
                </div>

                {batchItems.length === 0 ? (
                  <div className="py-12 text-center text-slate-400 space-y-2">
                    <Wallet className="w-10 h-10 mx-auto text-slate-300" />
                    <p className="text-sm font-semibold">Your payout batch is empty.</p>
                    <p className="text-xs">
                      Select workers from the directory on the left or add an ad-hoc recipient on the right.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] font-bold">
                          <th className="py-2.5 px-3">#</th>
                          <th className="py-2.5 px-3">Recipient</th>
                          <th className="py-2.5 px-3">Transfer Mode</th>
                          <th className="py-2.5 px-3">Account / Handle</th>
                          <th className="py-2.5 px-3">Category</th>
                          <th className="py-2.5 px-3">Amount (₹)</th>
                          <th className="py-2.5 px-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {batchItems.map((item, index) => (
                          <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                            <td className="py-2.5 px-3 font-mono text-slate-400">{index + 1}</td>
                            <td className="py-2.5 px-3">
                              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                                <span>{item.recipientName}</span>
                                {item.recipientType === 'registered_worker' ? (
                                  <span className="text-[9px] px-1.5 py-0.2 bg-blue-100 text-blue-700 rounded font-semibold uppercase">
                                    Registered
                                  </span>
                                ) : (
                                  <span className="text-[9px] px-1.5 py-0.2 bg-amber-100 text-amber-700 rounded font-semibold uppercase">
                                    Ad-hoc
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-slate-400 font-mono">
                                {item.workerCode || item.recipientPhone || '—'}
                              </div>
                            </td>
                            <td className="py-2.5 px-3">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold ${
                                  item.accountType === 'vpa'
                                    ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                }`}
                              >
                                {item.accountType === 'vpa' ? (
                                  <>
                                    <Smartphone className="w-3 h-3" />
                                    <span>UPI</span>
                                  </>
                                ) : (
                                  <>
                                    <CreditCard className="w-3 h-3" />
                                    <span>Bank IMPS</span>
                                  </>
                                )}
                              </span>
                            </td>
                            <td className="py-2.5 px-3">
                              {item.accountType === 'vpa' ? (
                                <input
                                  type="text"
                                  value={item.vpaAddress || ''}
                                  onChange={(e) => updateBatchItem(item.id, { vpaAddress: e.target.value })}
                                  placeholder="name@upi"
                                  className="font-mono text-xs px-2 py-1 bg-slate-50 border border-slate-200 rounded w-44 focus:outline-none focus:ring-1 focus:ring-blue-500"
                                />
                              ) : (
                                <div className="space-y-1">
                                  <input
                                    type="text"
                                    value={item.bankAccountNumber || ''}
                                    onChange={(e) => updateBatchItem(item.id, { bankAccountNumber: e.target.value })}
                                    placeholder="Account No"
                                    className="font-mono text-xs px-2 py-1 bg-slate-50 border border-slate-200 rounded w-36 focus:outline-none focus:ring-1 focus:ring-blue-500"
                                  />
                                  <input
                                    type="text"
                                    value={item.bankIfsc || ''}
                                    onChange={(e) => updateBatchItem(item.id, { bankIfsc: e.target.value.toUpperCase() })}
                                    placeholder="IFSC"
                                    maxLength={11}
                                    className="font-mono uppercase text-xs px-2 py-1 bg-slate-50 border border-slate-200 rounded w-28 ml-1 focus:outline-none focus:ring-1 focus:ring-blue-500"
                                  />
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3">
                              <select
                                value={item.category}
                                onChange={(e) => updateBatchItem(item.id, { category: e.target.value as 'wage' | 'advance' | 'kharcha' | 'bonus' })}
                                className="text-xs font-semibold px-2 py-1 bg-slate-50 border border-slate-200 rounded focus:outline-none"
                              >
                                <option value="wage">Wage</option>
                                <option value="advance">Advance</option>
                                <option value="kharcha">Kharcha</option>
                                <option value="bonus">Bonus</option>
                              </select>
                            </td>
                            <td className="py-2.5 px-3">
                              <input
                                type="number"
                                value={item.amount}
                                onChange={(e) =>
                                  updateBatchItem(item.id, { amount: parseFloat(e.target.value) || 0 })
                                }
                                className="w-24 text-xs font-black text-slate-900 px-2 py-1 bg-slate-50 border border-slate-200 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                              />
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              <button
                                type="button"
                                onClick={() => removeItem(item.id)}
                                className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors"
                                title="Remove from batch"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Bottom Navigation CTA */}
                {batchItems.length > 0 && (
                  <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
                    <div className="text-xs text-slate-500 flex items-center gap-2">
                      <Shield className="w-4 h-4 text-emerald-600" />
                      <span>Transactions will be recorded directly into the Worker Khata Ledger.</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setActiveTab('review_execute')}
                      className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-lg shadow-indigo-600/30 transition-all hover:gap-3"
                    >
                      <span>Proceed to Authorization Screen</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: REVIEW & AUTHORIZE (RACE CONDITION GUARD) */}
          {activeTab === 'review_execute' && (
            <div className="max-w-3xl mx-auto space-y-6">
              {/* Concurrency and Race Condition Safety Notice */}
              <div className="bg-gradient-to-br from-indigo-50 to-blue-50 border border-indigo-200 p-5 rounded-2xl shadow-sm space-y-3">
                <div className="flex items-center gap-2 text-indigo-900 font-bold text-sm">
                  <Lock className="w-4 h-4 text-indigo-600" />
                  <span>Multi-Owner Concurrency &amp; Idempotency Protection</span>
                </div>
                <p className="text-xs text-indigo-700 leading-relaxed">
                  If another administrator or owner clicks authorize at the exact same second, our atomic database
                  lock guarantees that <strong>only one single execution</strong> is permitted. The second request is
                  safely blocked, preventing duplicate money debit or duplicate bank transfers.
                </p>
                <div className="flex items-center gap-4 text-[11px] font-semibold text-indigo-800">
                  <span className="flex items-center gap-1">
                    <Check className="w-3.5 h-3.5 text-emerald-600" /> Banking Idempotency Keys Attached
                  </span>
                  <span className="flex items-center gap-1">
                    <Check className="w-3.5 h-3.5 text-emerald-600" /> Automatic Khata Ledger Recording
                  </span>
                </div>
              </div>

              {/* Execution Summary Card */}
              <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-5">
                <h3 className="text-base font-black text-slate-900 tracking-tight">
                  Authorization Summary for &quot;{batchTitle}&quot;
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                    <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Total Recipients</div>
                    <div className="text-2xl font-black text-slate-900 mt-1">{batchItems.length} Persons</div>
                    <div className="text-[11px] text-slate-500 mt-1">{upiCount} UPI • {bankCount} Bank IMPS</div>
                  </div>

                  <div className="bg-emerald-50 p-4 rounded-xl border border-emerald-200">
                    <div className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider">Total Payout Amount</div>
                    <div className="text-2xl font-black text-emerald-800 mt-1">₹{totalBatchAmount.toLocaleString('en-IN')}</div>
                    <div className="text-[11px] text-emerald-700 mt-1">Debit from RazorpayX Account</div>
                  </div>

                  <div className="bg-indigo-50 p-4 rounded-xl border border-indigo-200">
                    <div className="text-[10px] font-bold text-indigo-700 uppercase tracking-wider">Gateway Mode</div>
                    <div className="text-lg font-black text-indigo-900 mt-1">
                      {configStatus.isSimulation ? 'SIMULATION' : 'LIVE'}
                    </div>
                    <div className="text-[11px] text-indigo-700 mt-1">
                      {configStatus.isSimulation ? 'Sandbox Testing' : 'Real Bank Debit'}
                    </div>
                  </div>
                </div>

                {/* Execution Results View */}
                {executionResult && (
                  <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-3">
                    <div className="flex items-center gap-2 text-emerald-900 font-bold text-sm">
                      <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                      <span>{executionResult.message}</span>
                    </div>

                    <div className="text-xs text-emerald-800 space-y-1">
                      <div>Batch ID: <span className="font-mono font-bold">{executionResult.batchId}</span></div>
                      <div>Success: {executionResult.processedCount} payments • Failed: {executionResult.failedCount}</div>
                      <div>Khata Ledger Entries Recorded: {executionResult.ledgerEntryIds?.length || 0} entries</div>
                    </div>

                    <div className="pt-2 flex items-center gap-3">
                      <button
                        onClick={() => {
                          setBatchItems([]);
                          setActiveTab('batch_history');
                        }}
                        className="px-4 py-2 bg-emerald-700 text-white rounded-lg text-xs font-bold hover:bg-emerald-800"
                      >
                        View in Audit History
                      </button>
                      <button
                        onClick={onClose}
                        className="px-4 py-2 bg-white text-emerald-800 border border-emerald-300 rounded-lg text-xs font-bold hover:bg-emerald-50"
                      >
                        Close Modal
                      </button>
                    </div>
                  </div>
                )}

                {executionError && (
                  <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-3">
                    <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs font-bold text-rose-900">Execution Error</div>
                      <div className="text-xs text-rose-700 mt-0.5">{executionError}</div>
                    </div>
                  </div>
                )}

                {/* Progress Bar while executing */}
                {executing && (
                  <div className="space-y-2 py-2">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                      <span>Dispatching payouts to banking network...</span>
                      <span>Processing {executionProgress.current} of {executionProgress.total || batchItems.length} transfers</span>
                    </div>
                    <div className="w-full bg-slate-200 rounded-full h-3 overflow-hidden">
                      <div className="bg-indigo-600 h-3 rounded-full animate-pulse w-full"></div>
                    </div>
                  </div>
                )}

                {/* Actions */}
                {!executionResult && (
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-4">
                    <button
                      type="button"
                      onClick={() => setActiveTab('create_batch')}
                      disabled={executing}
                      className="px-4 py-2.5 text-xs font-bold text-slate-600 hover:text-slate-900 rounded-xl"
                    >
                      &larr; Back to Edit Items
                    </button>

                    <button
                      type="button"
                      onClick={handleAuthorizeBatch}
                      disabled={executing || batchItems.length === 0}
                      className={`px-8 py-3 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2.5 shadow-xl transition-all ${
                        executing
                          ? 'bg-slate-400 text-white cursor-wait'
                          : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/30'
                      }`}
                    >
                      <Zap className="w-4 h-4 fill-current" />
                      <span>{executing ? 'Executing Payouts...' : 'Approve & Execute Batch Payout'}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: BATCH AUDIT HISTORY */}
          {activeTab === 'batch_history' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Clock className="w-4 h-4 text-blue-600" />
                    <span>Historical Payout Batches</span>
                  </h3>
                  <p className="text-xs text-slate-500">
                    Chronological audit ledger of all RazorpayX disbursements
                  </p>
                </div>

                <button
                  onClick={loadHistory}
                  className="px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-200 rounded-lg flex items-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingBatches ? 'animate-spin' : ''}`} />
                  <span>Refresh History</span>
                </button>
              </div>

              {batchesHistory.length === 0 ? (
                <div className="bg-white p-12 text-center rounded-xl border border-slate-200 text-slate-400 space-y-2">
                  <Clock className="w-8 h-8 mx-auto text-slate-300" />
                  <p className="text-sm font-semibold">No payout batches recorded yet.</p>
                  <p className="text-xs">Once you execute a batch, it will appear here with full itemized details.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {batchesHistory.map((batch) => (
                    <div
                      key={batch.id}
                      className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                        <div>
                          <div className="text-sm font-bold text-slate-900">{batch.title}</div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            ID: {batch.id} • Initiated by: {batch.executedBy || 'Admin'}
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                              batch.status === 'completed'
                                ? 'bg-emerald-100 text-emerald-800'
                                : batch.status === 'partially_completed'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {batch.status.replace('_', ' ')}
                          </span>

                          <div className="text-right">
                            <div className="text-sm font-black text-slate-900">
                              ₹{batch.totalAmount?.toLocaleString('en-IN') || 0}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {batch.totalRecipients || batch.items?.length || 0} Recipients
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Itemized Recipients in this Batch */}
                      {batch.items && batch.items.length > 0 && (
                        <div className="bg-slate-50 rounded-lg p-3 overflow-x-auto">
                          <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">
                            Disbursed To:
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                            {batch.items.map((item, idx) => (
                              <div
                                key={idx}
                                className="bg-white p-2.5 rounded border border-slate-200 text-xs flex items-center justify-between gap-2"
                              >
                                <div>
                                  <div className="font-bold text-slate-800 truncate">{item.recipientName}</div>
                                  <div className="text-[10px] text-slate-500 font-mono">
                                    {item.utr ? `UTR: ${item.utr}` : item.accountType?.toUpperCase()}
                                  </div>
                                </div>
                                <div className="text-right shrink-0">
                                  <div className="font-bold text-slate-900">₹{item.amount}</div>
                                  <span
                                    className={`text-[9px] font-bold ${
                                      item.status === 'processed' ? 'text-emerald-600' : 'text-slate-500'
                                    }`}
                                  >
                                    {item.status}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: SETUP & SANDBOX GUIDE */}
          {activeTab === 'sandbox' && (
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-6 max-w-4xl mx-auto">
              <div>
                <h3 className="text-lg font-black text-slate-900 tracking-tight flex items-center gap-2">
                  <Shield className="w-5 h-5 text-indigo-600" />
                  <span>RazorpayX Payout System Configuration Guide</span>
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Everything you need to test now and effortlessly go live with your real RazorpayX Business Account.
                </p>
              </div>

              {/* Status Banner */}
              <div
                className={`p-4 rounded-xl border flex items-start gap-3 ${
                  configStatus.isSimulation
                    ? 'bg-amber-50 border-amber-200 text-amber-900'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                }`}
              >
                <Info className="w-5 h-5 shrink-0 mt-0.5 text-amber-600" />
                <div className="text-xs space-y-1">
                  <div className="font-bold">Current Gateway Mode: {configStatus.isSimulation ? 'Simulation Sandbox' : 'Live Production'}</div>
                  <p>{configStatus.environmentMessage}</p>
                </div>
              </div>

              {/* How it works in simulation vs live */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                    <Shield className="w-4 h-4 text-amber-600" />
                    <span>How Simulation Works Right Now</span>
                  </h4>
                  <ul className="text-xs text-slate-600 space-y-1.5 list-disc pl-4">
                    <li>Uses simulated balance (₹{configStatus.balance.toLocaleString('en-IN')}).</li>
                    <li>Generates valid realistic RazorpayX IDs (<code className="font-mono">pout_sim_...</code>) and UTR reference codes.</li>
                    <li>Simulates realistic banking network latency (300-500ms).</li>
                    <li><strong>Guaranteed zero money debited</strong> from your personal accounts.</li>
                    <li>Synchronizes all payouts into your Khata Ledger seamlessly.</li>
                  </ul>
                </div>

                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                    <Lock className="w-4 h-4 text-emerald-600" />
                    <span>How Going Live Works on Vercel</span>
                  </h4>
                  <ul className="text-xs text-slate-600 space-y-1.5 list-disc pl-4">
                    <li>Create your RazorpayX Current / Virtual Account.</li>
                    <li>Generate API Keys in RazorpayX Dashboard &rarr; Settings &rarr; API Keys.</li>
                    <li>Add the 4 environment variables in Vercel Project Settings:</li>
                    <li className="font-mono text-[11px] text-blue-700">RAZORPAYX_KEY_ID</li>
                    <li className="font-mono text-[11px] text-blue-700">RAZORPAYX_KEY_SECRET</li>
                    <li className="font-mono text-[11px] text-blue-700">RAZORPAYX_ACCOUNT_NUMBER</li>
                    <li className="font-mono text-[11px] text-blue-700">RAZORPAYX_WEBHOOK_SECRET</li>
                    <li>System automatically detects live credentials and switches to real transfers!</li>
                  </ul>
                </div>
              </div>

              {/* Documentation links */}
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-500">Need full architecture and step-by-step instructions?</span>
                <span className="font-bold text-blue-600">See docs/RAZORPAYX_PAYOUT_SYSTEM.md</span>
              </div>
            </div>
          )}
        </div>

        {/* 4. Footer */}
        <div className="bg-slate-50 border-t border-slate-200 px-6 py-3 shrink-0 flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span>RazorpayX Secure Payout Gateway v2.4</span>
          </div>

          <div className="flex items-center gap-4 font-medium">
            <span>Selected in Batch: <strong className="text-slate-900">{batchItems.length}</strong></span>
            <span>Total: <strong className="text-emerald-700">₹{totalBatchAmount.toLocaleString('en-IN')}</strong></span>
          </div>
        </div>
      </div>
    </div>
  );
}
