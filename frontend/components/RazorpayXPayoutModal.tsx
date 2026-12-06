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
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[#0a2540]/35 backdrop-blur-[1px] overflow-y-auto">
            <div className="bg-white rounded-lg shadow-lg border border-[#e3e8ee] w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden my-auto">
              {/* 1. Header */}
              <div className="bg-[#f7f9fc] text-[#1a1f36] px-6 py-4 shrink-0 flex flex-wrap items-center justify-between gap-4 border-b border-[#e3e8ee]">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-[#635bff] flex items-center justify-center text-white">
                      <Zap className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                          <h2 className="text-[17px] font-semibold tracking-tight text-[#1a1f36]">
                            Razorpay<span className="text-[#635bff]">X</span> Payout Hub
                          </h2>
                          {configStatus.isSimulation ? (
                              <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-[#fefaf0] text-[#9c6500] border border-[#f5dfa6] flex items-center gap-1">
                                <Shield className="w-3 h-3" />
                                Simulation Sandbox
                              </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-[#eefcf6] text-[#00875a] border border-[#bcead5] flex items-center gap-1">
                                  <CheckCircle2 className="w-3 h-3" />
                                  Live RazorpayX
                                </span>
                )}
                              </div>
                                <p className="text-[12px] text-[#697386]">
                                  Instant bulk payouts to 100+ registered &amp; unregistered workers via UPI &amp; Bank IMPS
                                </p>
                              </div>
                            </div>

                          {/* Account Balance & Close */}
                          <div className="flex items-center gap-3">
                                <div className="bg-white rounded-md px-3.5 py-2 border border-[#e3e8ee] text-right">
                                  <div className="text-[11px] font-medium text-[#697386]">
                                    {configStatus.isSimulation ? 'Simulated Sandbox Balance' : 'RazorpayX Available Balance'}
                                  </div>
                                    <div className="text-[16px] font-semibold text-[#00875a] tabular-nums flex items-center justify-end gap-1.5">
                                      ₹{configStatus.balance.toLocaleString('en-IN')}
                                      <button
                                        onClick={refreshStatus}
                                        title="Refresh balance"
                                        className="p-1 hover:bg-[#f7f9fc] rounded text-[#697386] hover:text-[#1a1f36] transition-colors"
                                      >
                                        <RefreshCw className={`w-3.5 h-3.5 ${loadingConfig ? 'animate-spin' : ''}`} />
                                      </button>
                                    </div>
                                  </div>

                                  <button
                                    onClick={onClose}
                                    className="p-1.5 text-[#697386] hover:text-[#1a1f36] hover:bg-[#e3e8ee]/60 rounded-md transition-colors"
                                    aria-label="Close modal"
                                  >
                                    <X className="w-5 h-5" />
                                  </button>
                                </div>
                              </div>

                              {/* 2. Navigation Tabs */}
                                  <div className="bg-white border-b border-[#e3e8ee] px-6 flex items-center justify-between shrink-0 overflow-x-auto">
                                    <div className="flex items-center space-x-6">
            <button
              onClick={() => setActiveTab('create_batch')}
              className={`py-3 text-[13px] font-medium border-b-2 flex items-center gap-1.5 transition-colors shrink-0 ${activeTab === 'create_batch'
                ? 'border-[#635bff] text-[#635bff] font-semibold'
                : 'border-transparent text-[#697386] hover:text-[#1a1f36]'
                }`}
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Create Batch ({batchItems.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('review_execute')}
              disabled={batchItems.length === 0}
              className={`py-3 text-[13px] font-medium border-b-2 flex items-center gap-1.5 transition-colors shrink-0 ${batchItems.length === 0
                ? 'opacity-45 cursor-not-allowed border-transparent text-[#8792a2]'
                : activeTab === 'review_execute'
                  ? 'border-[#635bff] text-[#635bff] font-semibold'
                  : 'border-transparent text-[#697386] hover:text-[#1a1f36]'
                }`}
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Review &amp; Authorize</span>
            </button>

            <button
              onClick={() => setActiveTab('batch_history')}
              className={`py-3 text-[13px] font-medium border-b-2 flex items-center gap-1.5 transition-colors shrink-0 ${activeTab === 'batch_history'
                ? 'border-[#635bff] text-[#635bff] font-semibold'
                : 'border-transparent text-[#697386] hover:text-[#1a1f36]'
                }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Batch Audit History ({batchesHistory.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('sandbox')}
              className = {`py-3 text-[13px] font-medium border-b-2 flex items-center gap-1.5 transition-colors shrink-0 ${activeTab === 'sandbox'
                                              ? 'border-[#635bff] text-[#635bff] font-semibold'
                                              : 'border-transparent text-[#697386] hover:text-[#1a1f36]'
                                          }`}
                                      >
                                        <Shield className="w-3.5 h-3.5" />
                                        <span>Setup &amp; Sandbox Guide</span>
                                      </button>
                                    </div>

                                      <div className="hidden sm:flex items-center gap-1.5 text-[11.5px] text-[#4f566b] py-2">
                                        <Lock className="w-3.5 h-3.5 text-[#00875a]" />
                                        <span className="font-medium">Idempotency &amp; Race-Condition Guard Active</span>
                                      </div>
                                    </div>

                                    {/* 3. Main Content Body */}
                                      <div className="flex-1 overflow-y-auto p-5 sm:p-6 bg-[#f7f9fc]">
                                        {/* TAB 1: CREATE BATCH */}
                                        {activeTab === 'create_batch' && (
                                            <div className="space-y-5">
                                              {/* Batch Title and Controls */}
                                                    <div className="bg-white p-4 rounded-lg border border-[#e3e8ee] flex flex-wrap items-center justify-between gap-4">
                                                      <div className="flex-1 min-w-[260px]">
                                                        <label className="block text-[12px] font-medium text-[#4f566b] mb-1">
                                                          Batch Reference / Description
                                                        </label>
                                                        <input
                                                          type="text"
                                                          value={batchTitle}
                                                          onChange={(e) => setBatchTitle(e.target.value)}
                                                          placeholder="e.g. Weekly Labour Advance Payout (Site A)"
                                                          className="w-full text-[13px] font-medium text-[#1a1f36] px-3 py-1.5 bg-white border border-[#d8dee4] rounded-md focus:outline-none focus:border-[#635bff]"
                                                        />
                                                      </div>

                                                      <div className="flex items-center gap-2">
                                                        <button
                                                          type="button"
                                                          onClick={handleSelectAllDueWorkers}
                                                          className="px-3 py-1.5 text-[12.5px] font-medium bg-[#f5f3ff] text-[#635bff] hover:bg-[#ebe7ff] rounded-md border border-[#e0dcff] flex items-center gap-1.5 transition-colors"
                                                        >
                                                          <Plus className="w-3.5 h-3.5" />
                                                          <span>Select All Workers with Due Balance ({summaries.filter(s => s.netPayableBalance > 0).length})</span>
                                                        </button>

                                                        {batchItems.length > 0 && (
                                                          <button
                                                            type="button"
                                                            onClick={() => setBatchItems([])}
                                                            className="px-3 py-1.5 text-[12.5px] font-medium text-[#c53030] hover:bg-[#fff5f5] rounded-md border border-[#fed7d7] transition-colors"
                                                          >
                                                            Clear Batch
                                                          </button>
                                                        )}
                                                      </div>
                                                    </div>

                                                    {/* Grid: Left Column: Registered Workers Picker, Right Column: Ad-hoc Recipient Form */}
                                                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                                                        {/* Registered Workers Selector (7 cols) */}
                                                          <div className="lg:col-span-7 bg-white p-5 rounded-lg border border-[#e3e8ee] space-y-4">
                                                            <div className="flex items-center justify-between">
                                                              <div>
                                                                  <h3 className="text-[14px] font-semibold text-[#1a1f36] flex items-center gap-1.5">
                                                                    <Users className="w-4 h-4 text-[#635bff]" />
                                                                    <span>Registered Workers Directory ({workers.length})</span>
                                                                  </h3>
                                                                    <p className="text-[12px] text-[#697386]">
                                                                      Click checkbox to add worker. Pre-populates attendance hajri balance.
                                                                    </p>
                                                                  </div>

                                                                  <div className="flex items-center gap-2">
                                                                      <label className="text-[12px] font-medium text-[#3c4257] flex items-center gap-1.5 cursor-pointer">
                                                                        <input
                                                                          type="checkbox"
                                                                          checked={filterDueOnly}
                                                                          onChange={(e) => setFilterDueOnly(e.target.checked)}
                                                                          className="rounded text-[#635bff] focus:ring-[#635bff]"
                                                                        />
                                                                        <span>Due Only (&gt;₹0)</span>
                                                                      </label>
                                                                  </div>
                                                              </div>

                                                              {/* Search Bar */}
                                                              <div className="relative">
                                                                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-[#8792a2]" />
                                                                <input
                                                                  type="text"
                                                                  value={searchDirectory}
                                                                  onChange={(e) => setSearchDirectory(e.target.value)}
                                                                  placeholder="Search worker by name, code or phone..."
                                                                  className="w-full pl-8 pr-3 py-1.5 text-[12.5px] bg-white border border-[#d8dee4] rounded-md text-[#1a1f36] placeholder-[#8792a2] focus:outline-none focus:border-[#635bff]"
                                                                />
                                                              </div>

                                                              {/* Workers List */}
                                                                <div className="max-h-[360px] overflow-y-auto space-y-2 pr-1">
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
                                                                          className={`p-3 rounded-md border flex items-center justify-between gap-3 cursor-pointer transition-colors ${isSelected
                                                                            ? 'bg-[#f5f3ff] border-[#635bff]'
                                                                            : 'bg-white hover:bg-[#f7f9fc] border-[#e3e8ee]'
                                                                            }`}
                                                                        >
                            <div className="flex items-center gap-3">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => {}}
                                className="w-4 h-4 rounded text-[#635bff] focus:ring-[#635bff] cursor-pointer"
                              />
                              <div>
                                <div className="text-[12.5px] font-medium text-[#1a1f36] flex items-center gap-1.5">
                                  <span>{worker.name}</span>
                                  {worker.workerCode && (
                                    <span className="text-[11px] font-mono px-1.5 py-0.2 bg-[#f7f9fc] border border-[#e3e8ee] text-[#4f566b] rounded">
                                      {worker.workerCode}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11.5px] text-[#697386] font-mono flex items-center gap-2">
                                  <span>{worker.phone || 'No phone'}</span>
                                  <span>•</span>
                                  <span className="text-[#4f566b]">
                                    {worker.payoutDetails?.vpaAddress || worker.upiId || 'Direct UPI'}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <div className="text-[11px] text-[#697386]">Hajri Due</div>
                              <div
                                className={`text-[13px] font-semibold tabular-nums ${dueBalance > 0 ? 'text-[#635bff]' : 'text-[#697386]'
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
                                                            <div className="lg:col-span-5 bg-white p-5 rounded-lg border border-[#e3e8ee] space-y-4">
                                                              <div>
                                                                  <h3 className="text-[14px] font-semibold text-[#1a1f36] flex items-center gap-1.5">
                                                                    <Plus className="w-4 h-4 text-[#00875a]" />
                                                                    <span>Add Ad-hoc / Unregistered Person</span>
                                                                  </h3>
                                                                    <p className="text-[12px] text-[#697386]">
                                                                      Send to any temporary worker, mistri or driver by UPI or Bank
                                                                    </p>
                                                                  </div>

                                                                  {adhocError && (
                                                                      <div className="p-2.5 rounded-md bg-[#fff5f5] border border-[#fed7d7] text-[12px] text-[#c53030] flex items-center gap-2 font-medium">
                                                                        <AlertCircle className="w-4 h-4 shrink-0" />
                                                                        <span>{adhocError}</span>
                                                                      </div>
                  )}

                                                                      <form onSubmit={handleAddAdhocRecipient} className="space-y-3">
                                                                        <div>
                                                                            <label className="block text-[12px] font-medium text-[#3c4257] mb-1">
                                                                              Full Name *
                                                                            </label>
                                                                            <input
                                                                              type="text"
                                                                              value={adhocName}
                                                                              onChange={(e) => setAdhocName(e.target.value)}
                                                                              placeholder="e.g. Ramesh Mistri"
                                                                              className="w-full text-[13px] text-[#1a1f36] px-3 py-1.5 bg-white border border-[#d8dee4] rounded-md focus:outline-none focus:border-[#635bff]"
                                                                            />
                                                                        </div>

                                                                          <div className="grid grid-cols-2 gap-2.5">
                                                                            <div>
                                                                                <label className="block text-[12px] font-medium text-[#3c4257] mb-1">
                                                                                  Mobile Number
                                                                                </label>
                                                                                <input
                                                                                  type="tel"
                                                                                  value={adhocPhone}
                                                                                  onChange={(e) => setAdhocPhone(e.target.value)}
                                                                                  placeholder="9876543210"
                                                                                  className="w-full text-[13px] text-[#1a1f36] px-3 py-1.5 bg-white border border-[#d8dee4] rounded-md focus:outline-none focus:border-[#635bff]"
                                                                                />
                                                                            </div>
                                                                            <div>
                                                                                <label className="block text-[12px] font-medium text-[#3c4257] mb-1">
                                                                                  Amount (₹) *
                                                                                </label>
                                                                                <input
                                                                                  type="number"
                                                                                  value={adhocAmount}
                                                                                  onChange={(e) => setAdhocAmount(e.target.value)}
                                                                                  placeholder="500"
                                                                                  className="w-full text-[13px] font-medium text-[#1a1f36] tabular-nums px-3 py-1.5 bg-white border border-[#d8dee4] rounded-md focus:outline-none focus:border-[#635bff]"
                                                                                />
                                                                            </div>
                                                                          </div>

                                                                          {/* Account Type Selector */}
                                                                          <div>
                                                                              <label className="block text-[12px] font-medium text-[#3c4257] mb-1">
                                                                                Transfer Mode
                                                                              </label>
                                                                              <div className="grid grid-cols-2 gap-2">
                                                                                <button
                                                                                  type="button"
                                                                                  onClick={() => setAdhocAccountType('vpa')}
                                                                                  className={`py-1.5 px-3 rounded-md text-[12px] font-medium flex items-center justify-center gap-1.5 border transition-colors ${adhocAccountType === 'vpa'
                                                                                    ? 'bg-[#635bff] text-white border-[#635bff]'
                                                                                    : 'bg-white text-[#3c4257] border-[#d8dee4] hover:bg-[#f7f9fc]'
                                                                                    }`}
                                                                                >
                          <Smartphone className="w-3.5 h-3.5" />
                          <span>UPI ID / Phone</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setAdhocAccountType('bank_account')}
                                                                                  className = {`py-1.5 px-3 rounded-md text-[12px] font-medium flex items-center justify-center gap-1.5 border transition-colors ${adhocAccountType === 'bank_account'
                                                                                        ? 'bg-[#635bff] text-white border-[#635bff]'
                                                                                        : 'bg-white text-[#3c4257] border-[#d8dee4] hover:bg-[#f7f9fc]'
                                                                                    }`}
                        >
                                                                                <CreditCard className="w-3.5 h-3.5" />
                                                                                <span>Bank A/C + IFSC</span>
                                                                              </button>
                                                                          </div>
                                                                        </div>

                                                                        {adhocAccountType === 'vpa' ? (
                                                                          <div>
                                                                              <label className="block text-[12px] font-medium text-[#3c4257] mb-1">
                                                                                UPI ID / UPI Mobile *
                                                                              </label>
                                                                              <input
                                                                                type="text"
                                                                                value={adhocUpi}
                                                                                onChange={(e) => setAdhocUpi(e.target.value)}
                                                                                placeholder="9876543210@paytm or worker@oksbi"
                                                                                className="w-full text-[12.5px] font-mono text-[#1a1f36] px-3 py-1.5 bg-white border border-[#d8dee4] rounded-md focus:outline-none focus:border-[#635bff]"
                                                                              />
                                                                          </div>
                                                                        ) : (
                                                                          <div className="space-y-2">
                                                                            <div>
                                                                                <label className="block text-[12px] font-medium text-[#3c4257] mb-1">
                                                                                  Bank Account Number *
                                                                                </label>
                                                                                <input
                                                                                  type="text"
                                                                                  value={adhocBankAcc}
                                                                                  onChange={(e) => setAdhocBankAcc(e.target.value)}
                                                                                  placeholder="e.g. 5010023491823"
                                                                                  className="w-full text-[12.5px] font-mono text-[#1a1f36] px-3 py-1.5 bg-white border border-[#d8dee4] rounded-md focus:outline-none focus:border-[#635bff]"
                                                                                />
                                                                            </div>
                                                                            <div>
                                                                                <label className="block text-[12px] font-medium text-[#3c4257] mb-1">
                                                                                  IFSC Code (11 Digits) *
                                                                                </label>
                                                                                <input
                                                                                  type="text"
                                                                                  value={adhocIfsc}
                                                                                  onChange={(e) => setAdhocIfsc(e.target.value.toUpperCase())}
                                                                                  placeholder="SBIN0001234"
                                                                                  maxLength={11}
                                                                                  className="w-full text-[12.5px] font-mono uppercase text-[#1a1f36] px-3 py-1.5 bg-white border border-[#d8dee4] rounded-md focus:outline-none focus:border-[#635bff]"
                                                                                />
                                                                            </div>
                                                                          </div>
                                                                        )}

                                                                          <div className="grid grid-cols-2 gap-2.5">
                                                                            <div>
                                                                                <label className="block text-[12px] font-medium text-[#3c4257] mb-1">
                                                                                  Category
                                                                                </label>
                                                                                <select
                                                                                  value={adhocCategory}
                                                                                  onChange={(e) => setAdhocCategory(e.target.value as 'wage' | 'advance' | 'kharcha' | 'bonus')}
                                                                                  className="w-full text-[12.5px] text-[#1a1f36] px-3 py-1.5 bg-white border border-[#d8dee4] rounded-md focus:outline-none focus:border-[#635bff]"
                                                                                >
                                                                                  <option value="wage">Wage (Mazdoori)</option>
                                                                                  <option value="advance">Advance</option>
                                                                                  <option value="kharcha">Kharcha / Food</option>
                                                                                  <option value="bonus">Bonus</option>
                                                                                </select>
                                                                            </div>
                                                                            <div>
                                                                                <label className="block text-[12px] font-medium text-[#3c4257] mb-1">
                                                                                  Remarks / Note
                                                                                </label>
                                                                                <input
                                                                                  type="text"
                                                                                  value={adhocNotes}
                                                                                  onChange={(e) => setAdhocNotes(e.target.value)}
                                                                                  placeholder="e.g. Plumber overtime"
                                                                                  className="w-full text-[12.5px] text-[#1a1f36] px-3 py-1.5 bg-white border border-[#d8dee4] rounded-md focus:outline-none focus:border-[#635bff]"
                                                                                />
                                                                            </div>
                                                                          </div>

                                                                          <button
                                                                            type="submit"
                                                                            className="w-full py-2 px-4 bg-[#635bff] hover:bg-[#5469d4] text-white rounded-md text-[12.5px] font-medium flex items-center justify-center gap-1.5 transition-colors"
                                                                          >
                                                                            <Plus className="w-4 h-4" />
                                                                            <span>Add This Person to Batch</span>
                                                                          </button>
                                                                      </form>
                                                                    </div>
              </div>

                                                              {/* Current Batch Table */}
                                                                  <div className="bg-white p-5 rounded-lg border border-[#e3e8ee] space-y-4">
                                                                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e3e8ee] pb-3">
                                                                      <div>
                                                                          <h3 className="text-[14px] font-semibold text-[#1a1f36] flex items-center gap-1.5">
                                                                            <Wallet className="w-4 h-4 text-[#635bff]" />
                                                                            <span>Current Batch Payment Items ({batchItems.length})</span>
                                                                          </h3>
                                                                            <p className="text-[12px] text-[#697386]">
                                                                              Review and adjust payout amounts or recipient accounts prior to authorization
                                                                            </p>
                                                                          </div>

                                                                          {batchItems.length > 0 && (
                                                                                <div className="flex items-center gap-3 text-[12px] font-medium">
                                                                                  <div className="bg-[#f7f9fc] border border-[#e3e8ee] px-3 py-1 rounded-md text-[#3c4257]">
                                                                                    {upiCount} UPI • {bankCount} Bank IMPS
                                                                                  </div>
                                                                                    <div className="bg-[#eefcf6] px-3 py-1 rounded-md text-[#00875a] border border-[#bcead5] font-semibold tabular-nums">
                                                                                      Total: ₹{totalBatchAmount.toLocaleString('en-IN')}
                                                                                    </div>
                                                                                  </div>
                  )}
                                                                                </div>

                                                                                {batchItems.length === 0 ? (
                                                                                      <div className="py-10 text-center text-[#697386] space-y-2">
                                                                                        <Wallet className="w-8 h-8 mx-auto text-[#a3acb9]" />
                                                                                        <p className="text-[13.5px] font-medium text-[#1a1f36]">Your payout batch is empty.</p>
                                                                                        <p className="text-[12px]">
                                                                                          Select workers from the directory on the left or add an ad-hoc recipient on the right.
                                                                                        </p>
                                                                                      </div>
                                                                                      ) : (
                                                                                      <div className="overflow-x-auto">
                                                                                          <table className="w-full text-left text-[12.5px] border-collapse">
                                                                                            <thead>
                                                                                                <tr className="bg-[#f7f9fc] border-b border-[#e3e8ee] text-[#697386] text-[11.5px] font-medium">
                                                                                                  <th className="py-2.5 px-3 font-medium">#</th>
                                                                                                  <th className="py-2.5 px-3 font-medium">Recipient</th>
                                                                                                  <th className="py-2.5 px-3 font-medium">Transfer Mode</th>
                                                                                                  <th className="py-2.5 px-3 font-medium">Account / Handle</th>
                                                                                                  <th className="py-2.5 px-3 font-medium">Category</th>
                                                                                                  <th className="py-2.5 px-3 font-medium">Amount (₹)</th>
                                                                                                  <th className="py-2.5 px-3 text-right font-medium">Actions</th>
                                                                                                </tr>
                                                                                            </thead>
                                                                                              <tbody className="divide-y divide-[#e3e8ee]">
                                                                                                {batchItems.map((item, index) => (
                                                                                                    <tr key={item.id} className="hover:bg-[#f7f9fc] transition-colors">
                                                                                                      <td className="py-2.5 px-3 font-mono text-[#8792a2]">{index + 1}</td>
                                                                                                      <td className="py-2.5 px-3">
                                                                                                          <div className="font-medium text-[#1a1f36] flex items-center gap-1.5">
                                                                                                            <span>{item.recipientName}</span>
                                                                                                            {item.recipientType === 'registered_worker' ? (
                                                                                                                <span className="text-[10px] px-1.5 py-0.5 bg-[#f5f3ff] text-[#635bff] rounded font-medium">
                                                                                                                  Registered
                                                                                                                </span>
                                                                                                                ) : (
                                                                                                                  <span className="text-[10px] px-1.5 py-0.5 bg-[#fefaf0] text-[#9c6500] rounded font-medium">
                                                                                                                    Ad-hoc
                                                                                                                  </span>
                                )}
                                                                                                                </div>
                                                                                                                  <div className="text-[11px] text-[#8792a2] font-mono">
                                                                                                                    {item.workerCode || item.recipientPhone || '—'}
                                                                                                                  </div>
                                                                                                                </td>
                                                                                                                <td className="py-2.5 px-3">
                                                                                                                  <span
                                                                                                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium ${item.accountType === 'vpa'
                                                                                                                      ? 'bg-[#f5f3ff] text-[#635bff] border border-[#e0dcff]'
                                                                                                                      : 'bg-[#eefcf6] text-[#00875a] border border-[#bcead5]'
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
                                  className="font-mono text-[12px] px-2 py-1 bg-white border border-[#d8dee4] rounded w-44 focus:outline-none focus:border-[#635bff]"
                                />
                              ) : (
                                <div className="space-y-1">
                                  <input
                                    type="text"
                                    value={item.bankAccountNumber || ''}
                                    onChange={(e) => updateBatchItem(item.id, { bankAccountNumber: e.target.value })}
                                    placeholder="Account No"
                                    className="font-mono text-[12px] px-2 py-1 bg-white border border-[#d8dee4] rounded w-36 focus:outline-none focus:border-[#635bff]"
                                  />
                                  <input
                                    type="text"
                                    value={item.bankIfsc || ''}
                                    onChange={(e) => updateBatchItem(item.id, { bankIfsc: e.target.value.toUpperCase() })}
                                    placeholder="IFSC"
                                    maxLength={11}
                                    className="font-mono uppercase text-[12px] px-2 py-1 bg-white border border-[#d8dee4] rounded w-28 ml-1 focus:outline-none focus:border-[#635bff]"
                                  />
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3">
                              <select
                                value={item.category}
                                onChange={(e) => updateBatchItem(item.id, { category: e.target.value as 'wage' | 'advance' | 'kharcha' | 'bonus' })}
                                className="text-[12px] px-2 py-1 bg-white border border-[#d8dee4] rounded focus:outline-none focus:border-[#635bff]"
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
                                className="w-24 text-[12.5px] font-medium text-[#1a1f36] tabular-nums px-2 py-1 bg-white border border-[#d8dee4] rounded focus:outline-none focus:border-[#635bff]"
                              />
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              <button
                                type="button"
                                onClick={() => removeItem(item.id)}
                                className="p-1 text-[#8792a2] hover:text-[#c53030] rounded transition-colors"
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
                  <div className="pt-4 border-t border-[#e3e8ee] flex flex-wrap items-center justify-between gap-4">
                    <div className="text-[12px] text-[#697386] flex items-center gap-1.5">
                      <Shield className="w-4 h-4 text-[#00875a]" />
                      <span>Transactions will be recorded directly into the Worker Khata Ledger.</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setActiveTab('review_execute')}
                      className="px-5 py-2 bg-[#635bff] hover:bg-[#5469d4] text-white rounded-md text-[12.5px] font-medium flex items-center gap-1.5 transition-colors"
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
            <div className="max-w-3xl mx-auto space-y-5">
              {/* Concurrency and Race Condition Safety Notice */}
              <div className="bg-[#f5f3ff] border border-[#e0dcff] p-4 rounded-lg space-y-2.5">
                <div className="flex items-center gap-2 text-[#1a1f36] font-semibold text-[13.5px]">
                  <Lock className="w-4 h-4 text-[#635bff]" />
                  <span>Multi-Owner Concurrency &amp; Idempotency Protection</span>
                </div>
                <p className="text-[12px] text-[#4f566b] leading-relaxed">
                  If another administrator or owner clicks authorize at the exact same second, our atomic database
                  lock guarantees that <strong>only one single execution</strong> is permitted. The second request is
                  safely blocked, preventing duplicate money debit or duplicate bank transfers.
                </p>
                <div className="flex flex-wrap items-center gap-4 text-[11.5px] font-medium text-[#3c4257]">
                  <span className="flex items-center gap-1">
                    <Check className="w-3.5 h-3.5 text-[#00875a]" /> Banking Idempotency Keys Attached
                  </span>
                  <span className="flex items-center gap-1">
                    <Check className="w-3.5 h-3.5 text-[#00875a]" /> Automatic Khata Ledger Recording
                  </span>
                </div>
              </div>

              {/* Execution Summary Card */}
              <div className="bg-white p-5 sm:p-6 rounded-lg border border-[#e3e8ee] space-y-5">
                <h3 className="text-[16px] font-semibold text-[#1a1f36] tracking-tight">
                  Authorization Summary for &quot;{batchTitle}&quot;
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-3 bg-white rounded-lg border border-[#e3e8ee] divide-y sm:divide-y-0 sm:divide-x divide-[#e3e8ee]">
                  <div className="p-4">
                    <div className="text-[12px] font-medium text-[#697386]">Total recipients</div>
                    <div className="text-[20px] font-semibold text-[#1a1f36] mt-1 tabular-nums">{batchItems.length} Persons</div>
                    <div className="text-[11.5px] text-[#8792a2] mt-0.5">{upiCount} UPI • {bankCount} Bank IMPS</div>
                  </div>

                  <div className="p-4">
                    <div className="text-[12px] font-medium text-[#697386]">Total payout amount</div>
                    <div className="text-[20px] font-semibold text-[#00875a] mt-1 tabular-nums">₹{totalBatchAmount.toLocaleString('en-IN')}</div>
                    <div className="text-[11.5px] text-[#8792a2] mt-0.5">Debit from RazorpayX Account</div>
                  </div>

                  <div className="p-4">
                    <div className="text-[12px] font-medium text-[#697386]">Gateway mode</div>
                    <div className="text-[18px] font-semibold text-[#635bff] mt-1">
                      {configStatus.isSimulation ? 'SIMULATION' : 'LIVE'}
                    </div>
                    <div className="text-[11.5px] text-[#8792a2] mt-0.5">
                      {configStatus.isSimulation ? 'Sandbox Testing' : 'Real Bank Debit'}
                    </div>
                  </div>
                </div>

                {/* Execution Results View */}
                {executionResult && (
                  <div className="p-4 rounded-md bg-[#eefcf6] border border-[#bcead5] space-y-3">
                    <div className="flex items-center gap-2 text-[#00875a] font-semibold text-[13.5px]">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{executionResult.message}</span>
                    </div>

                    <div className="text-[12px] text-[#3c4257] space-y-1">
                      <div>Batch ID: <span className="font-mono font-medium">{executionResult.batchId}</span></div>
                      <div>Success: {executionResult.processedCount} payments • Failed: {executionResult.failedCount}</div>
                      <div>Khata Ledger Entries Recorded: {executionResult.ledgerEntryIds?.length || 0} entries</div>
                    </div>

                    <div className="pt-2 flex items-center gap-2.5">
                      <button
                        onClick={() => {
                          setBatchItems([]);
                          setActiveTab('batch_history');
                        }}
                        className="px-3.5 py-1.5 bg-[#00875a] text-white rounded-md text-[12.5px] font-medium hover:bg-[#006e49]"
                      >
                        View in Audit History
                      </button>
                      <button
                        onClick={onClose}
                        className="px-3.5 py-1.5 bg-white text-[#3c4257] border border-[#d8dee4] rounded-md text-[12.5px] font-medium hover:bg-[#f7f9fc]"
                      >
                        Close Modal
                      </button>
                    </div>
                  </div>
                )}

                {executionError && (
                  <div className="p-4 rounded-md bg-[#fff5f5] border border-[#fed7d7] flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-[#c53030] shrink-0 mt-0.5" />
                    <div>
                      <div className="text-[12.5px] font-semibold text-[#c53030]">Execution Error</div>
                      <div className="text-[12px] text-[#c53030] mt-0.5">{executionError}</div>
                    </div>
                  </div>
                )}

                {/* Progress Bar while executing */}
                {executing && (
                  <div className="space-y-2 py-2">
                    <div className="flex items-center justify-between text-[12px] font-medium text-[#3c4257]">
                      <span>Dispatching payouts to banking network...</span>
                      <span>Processing {executionProgress.current} of {executionProgress.total || batchItems.length} transfers</span>
                    </div>
                    <div className="w-full bg-[#e3e8ee] rounded-full h-2 overflow-hidden">
                      <div className="bg-[#635bff] h-2 rounded-full animate-pulse w-full"></div>
                    </div>
                  </div>
                )}

                {/* Actions */}
                {!executionResult && (
                  <div className="pt-3 border-t border-[#e3e8ee] flex items-center justify-between gap-4">
                    <button
                      type="button"
                      onClick={() => setActiveTab('create_batch')}
                      disabled={executing}
                      className="px-3.5 py-1.5 text-[12.5px] font-medium text-[#4f566b] hover:text-[#1a1f36] rounded-md border border-[#d8dee4] bg-white hover:bg-[#f7f9fc]"
                    >
                      &larr; Back to Edit Items
                    </button>

                    <button
                      type="button"
                      onClick={handleAuthorizeBatch}
                      disabled={executing || batchItems.length === 0}
                                                                                                                    className = {`px-5 py-2 rounded-md text-[12.5px] font-medium flex items-center gap-2 transition-colors ${executing
                                                                                                                          ? 'bg-[#a3acb9] text-white cursor-wait'
                                                                                                                          : 'bg-[#635bff] hover:bg-[#5469d4] text-white'
                                                                                                                      }`}
                    >
                                                                                                                  <Zap className="w-4 h-4" />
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
                                                                                                                  <h3 className="text-[14px] font-semibold text-[#1a1f36] flex items-center gap-1.5">
                                                                                                                    <Clock className="w-4 h-4 text-[#635bff]" />
                                                                                                                    <span>Historical Payout Batches</span>
                                                                                                                  </h3>
                                                                                                                    <p className="text-[12px] text-[#697386]">
                                                                                                                      Chronological audit ledger of all RazorpayX disbursements
                                                                                                                    </p>
                                                                                                                  </div>

                                                                                                                  <button
                                                                                                                    onClick={loadHistory}
                                                                                                                    className="px-3 py-1.5 text-[12px] font-medium text-[#3c4257] bg-white border border-[#d8dee4] hover:bg-[#f7f9fc] rounded-md flex items-center gap-1.5"
                                                                                                                  >
                                                                                                                    <RefreshCw className={`w-3.5 h-3.5 ${loadingBatches ? 'animate-spin' : ''}`} />
                                                                                                                    <span>Refresh History</span>
                                                                                                                  </button>
                                                                                                              </div>

                                                                                                              {batchesHistory.length === 0 ? (
                                                                                                                  <div className="bg-white p-10 text-center rounded-lg border border-[#e3e8ee] text-[#697386] space-y-2">
                                                                                                                    <Clock className="w-8 h-8 mx-auto text-[#a3acb9]" />
                                                                                                                    <p className="text-[13.5px] font-medium text-[#1a1f36]">No payout batches recorded yet.</p>
                                                                                                                    <p className="text-[12px]">Once you execute a batch, it will appear here with full itemized details.</p>
                                                                                                                  </div>
                                                                                                                  ) : (
                                                                                                                  <div className="space-y-3">
                                                                                                                    {batchesHistory.map((batch) => (
                                                                                                                      <div
                                                                                                                        key={batch.id}
                                                                                                                        className="bg-white p-5 rounded-lg border border-[#e3e8ee] space-y-3"
                                                                                                                      >
                                                                                                                          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e3e8ee] pb-3">
                                                                                                                            <div>
                                                                                                                                <div className="text-[14px] font-semibold text-[#1a1f36]">{batch.title}</div>
                                                                                                                                <div className="text-[11.5px] text-[#697386] font-mono">
                                                                                                                                  ID: {batch.id} • Initiated by: {batch.executedBy || 'Admin'}
                                                                                                                                </div>
                                                                                                                              </div>

                                                                                                                              <div className="flex items-center gap-3">
                                                                                                                               <span
                                                                                                                                  className={`px-2 py-0.5 rounded text-[11px] font-medium capitalize border ${batch.status === 'completed'
                                                                                                                                    ? 'bg-[#eefcf6] text-[#00875a] border-[#bcead5]'
                                                                                                                                    : batch.status === 'partially_completed'
                                                                                                                                      ? 'bg-[#fefaf0] text-[#9c6500] border-[#f5dfa6]'
                                                                                                                                      : 'bg-[#fff5f5] text-[#c53030] border-[#fed7d7]'
                                                                                                                                    }`}
                                                                                                                                >
                            {batch.status.replace('_', ' ')}
                          </span>

                          <div className="text-right">
                            <div className="text-[14px] font-semibold text-[#1a1f36] tabular-nums">
                              ₹{batch.totalAmount?.toLocaleString('en-IN') || 0}
                            </div>
                            <div className="text-[11px] text-[#8792a2]">
                              {batch.totalRecipients || batch.items?.length || 0} Recipients
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Itemized Recipients in this Batch */}
                      {batch.items && batch.items.length > 0 && (
                        <div className="bg-[#f7f9fc] rounded-md p-3 border border-[#e3e8ee] overflow-x-auto">
                          <div className="text-[11.5px] font-medium text-[#697386] mb-2">
                            Disbursed To:
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                            {batch.items.map((item, idx) => (
                              <div
                                key={idx}
                                className="bg-white p-2.5 rounded border border-[#e3e8ee] text-[12px] flex items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <div className="font-medium text-[#1a1f36] truncate">{item.recipientName}</div>
                                  <div className="text-[11px] text-[#697386] font-mono">
                                    {item.utr ? `UTR:${item.utr}` : item.accountType?.toUpperCase()}
                                  </div>
                                </div>
                                <div className="text-right shrink-0">
                                  <div className="font-semibold text-[#1a1f36] tabular-nums">₹{item.amount}</div>
                                  <span
                                    className={`text-[10.5px] font-medium ${item.status === 'processed' ? 'text-[#00875a]' : 'text-[#697386]'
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
                                                                                                                <div className="bg-white p-6 rounded-lg border border-[#e3e8ee] space-y-5 max-w-4xl mx-auto">
                                                                                                                  <div>
                                                                                                                      <h3 className="text-[16px] font-semibold text-[#1a1f36] tracking-tight flex items-center gap-2">
                                                                                                                        <Shield className="w-4 h-4 text-[#635bff]" />
                                                                                                                        <span>RazorpayX Payout System Configuration Guide</span>
                                                                                                                      </h3>
                                                                                                                        <p className="text-[12.5px] text-[#697386] mt-0.5">
                                                                                                                          Everything you need to test now and effortlessly go live with your real RazorpayX Business Account.
                                                                                                                        </p>
                                                                                                                      </div>

                                                                                                                      {/* Status Banner */}
                                                                                                                      <div
                                                                                                                        className={`p-4 rounded-md border flex items-start gap-2.5 ${configStatus.isSimulation
                                                                                                                          ? 'bg-[#fefaf0] border-[#f5dfa6] text-[#9c6500]'
                                                                                                                          : 'bg-[#eefcf6] border-[#bcead5] text-[#00875a]'
                                                                                                                          }`}
                                                                                                                      >
                <Info className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="text-[12.5px] space-y-0.5">
                  <div className="font-semibold">Current Gateway Mode: {configStatus.isSimulation ? 'Simulation Sandbox' : 'Live Production'}</div>
                  <p className="text-[#3c4257]">{configStatus.environmentMessage}</p>
                </div>
              </div>

              {/* How it works in simulation vs live */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-[#f7f9fc] p-4 rounded-md border border-[#e3e8ee] space-y-2">
                  <h4 className="text-[12.5px] font-semibold text-[#1a1f36] flex items-center gap-1.5">
                    <Shield className="w-4 h-4 text-[#9c6500]" />
                    <span>How Simulation Works Right Now</span>
                  </h4>
                  <ul className="text-[12px] text-[#4f566b] space-y-1.5 list-disc pl-4">
                    <li>Uses simulated balance (₹{configStatus.balance.toLocaleString('en-IN')}).</li>
                    <li>Generates valid realistic RazorpayX IDs (<code className="font-mono">pout_sim_...</code>) and UTR reference codes.</li>
                    <li>Simulates realistic banking network latency (300-500ms).</li>
                    <li><strong>Guaranteed zero money debited</strong> from your personal accounts.</li>
                    <li>Synchronizes all payouts into your Khata Ledger seamlessly.</li>
                  </ul>
                </div>

                <div className="bg-[#f7f9fc] p-4 rounded-md border border-[#e3e8ee] space-y-2">
                  <h4 className="text-[12.5px] font-semibold text-[#1a1f36] flex items-center gap-1.5">
                    <Lock className="w-4 h-4 text-[#00875a]" />
                    <span>How Going Live Works on Vercel</span>
                  </h4>
                  <ul className="text-[12px] text-[#4f566b] space-y-1.5 list-disc pl-4">
                    <li>Create your RazorpayX Current / Virtual Account.</li>
                    <li>Generate API Keys in RazorpayX Dashboard &rarr; Settings &rarr; API Keys.</li>
                    <li>Add the 4 environment variables in Vercel Project Settings:</li>
                    <li className="font-mono text-[11.5px] text-[#635bff]">RAZORPAYX_KEY_ID</li>
                    <li className="font-mono text-[11.5px] text-[#635bff]">RAZORPAYX_KEY_SECRET</li>
                    <li className="font-mono text-[11.5px] text-[#635bff]">RAZORPAYX_ACCOUNT_NUMBER</li>
                    <li className="font-mono text-[11.5px] text-[#635bff]">RAZORPAYX_WEBHOOK_SECRET</li>
                    <li>System automatically detects live credentials and switches to real transfers!</li>
                  </ul>
                </div>
              </div>

              {/* Documentation links */}
              <div className="pt-3 border-t border-[#e3e8ee] flex items-center justify-between text-[12px]">
                <span className="text-[#697386]">Need full architecture and step-by-step instructions?</span>
                <span className="font-medium text-[#635bff]">See docs/RAZORPAYX_PAYOUT_SYSTEM.md</span>
              </div>
            </div>
          )}
        </div>

        {/* 4. Footer */}
        <div className="bg-white border-t border-[#e3e8ee] px-6 py-3 shrink-0 flex items-center justify-between text-[12px] text-[#697386]">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#00875a]"></span>
            <span>RazorpayX Secure Payout Gateway v2.4</span>
          </div>

          <div className="flex items-center gap-4 font-medium">
            <span>Selected in Batch: <strong className="text-[#1a1f36] tabular-nums">{batchItems.length}</strong></span>
            <span>Total: <strong className="text-[#00875a] tabular-nums">₹{totalBatchAmount.toLocaleString('en-IN')}</strong></span>
          </div>
        </div>
      </div>
    </div>
  );
}
