'use client';

import React, { useState, useMemo } from 'react';
import {
  Building2,
  Receipt,
  CreditCard,
  Plus,
  Printer,
  ExternalLink,
  X,
  Filter,
  Store,
} from 'lucide-react';
import { PaymentLedgerService } from '@/services/payment-ledger.service';
import { getTodayDateString } from '@/lib/formatters';
import type { VendorSummary } from '@/services/vendors.service';

interface VendorProfileDossierProps {
  vendor: VendorSummary;
  onVendorUpdated?: () => void;
}

export default function VendorProfileDossier({
  vendor,
  onVendorUpdated,
}: VendorProfileDossierProps) {
  const [activeTab, setActiveTab] = useState<'overview' | 'payments' | 'details'>('overview');
  const [periodFilter, setPeriodFilter] = useState<'all' | 'this_month' | 'last_month' | 'this_week'>('all');

  // Quick Record Payment Modal
  const [showAddPaymentModal, setShowAddPaymentModal] = useState<boolean>(false);
  const [payAmount, setPayAmount] = useState<string>('');
  const [payMethod, setPayMethod] = useState<'gpay' | 'phonepe' | 'paytm' | 'cash' | 'bank_transfer'>('gpay');
  const [payNotes, setPayNotes] = useState<string>('');
  const [payUpi, setPayUpi] = useState<string>(vendor.upiId || '');
  const [paySubmitting, setPaySubmitting] = useState<boolean>(false);

  // Zoom Receipt Screenshot Modal
  const [previewReceiptUrl, setPreviewReceiptUrl] = useState<string | null>(null);

  const today = getTodayDateString();

  // Filter payments by period
  const filteredPayments = useMemo(() => {
    if (periodFilter === 'all') return vendor.allPayments;

    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();

    if (periodFilter === 'this_month') {
      const monthPrefix = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`;
      return vendor.allPayments.filter((p) => (p.paymentDate || '').startsWith(monthPrefix));
    }

    if (periodFilter === 'last_month') {
      const prevDate = new Date(currentYear, currentMonth - 1, 1);
      const prevMonthPrefix = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;
      return vendor.allPayments.filter((p) => (p.paymentDate || '').startsWith(prevMonthPrefix));
    }

    if (periodFilter === 'this_week') {
      const oneWeekAgo = new Date();
      oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);
      const cutoffStr = oneWeekAgo.toISOString().split('T')[0] || '';
      return vendor.allPayments.filter((p) => (p.paymentDate || '') >= cutoffStr);
    }

    return vendor.allPayments;
  }, [vendor.allPayments, periodFilter]);

  const totalPaidInPeriod = useMemo(() => {
    return filteredPayments.reduce((sum, p) => sum + p.amount, 0);
  }, [filteredPayments]);

  const avgBillAmount = useMemo(() => {
    return filteredPayments.length > 0 ? Math.round(totalPaidInPeriod / filteredPayments.length) : 0;
  }, [totalPaidInPeriod, filteredPayments]);

  // Site breakdown for this vendor
  const siteBreakdown = useMemo(() => {
    const siteMap: Record<string, { amount: number; count: number; name: string }> = {};
    filteredPayments.forEach((p) => {
      const sId = p.siteId || 'unassigned';
      if (!siteMap[sId]) {
        siteMap[sId] = {
          name: p.siteName || (sId === 'unassigned' ? 'General Site Expenses' : `Site #${sId.slice(0, 6)}`),
          amount: 0,
          count: 0,
        };
      }
      siteMap[sId].amount += p.amount;
      siteMap[sId].count += 1;
    });

    return Object.entries(siteMap).map(([sId, data]) => {
      const pct = totalPaidInPeriod > 0 ? Math.round((data.amount / totalPaidInPeriod) * 100) : 0;
      return {
        siteId: sId,
        siteName: data.name,
        amount: data.amount,
        count: data.count,
        pct,
      };
    }).sort((a, b) => b.amount - a.amount);
  }, [filteredPayments, totalPaidInPeriod]);

  // Handle Record New Payment
  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(payAmount);
    if (isNaN(amt) || amt <= 0) return;

    setPaySubmitting(true);
    try {
      await PaymentLedgerService.recordPayment({
        paidTo: vendor.name,
        amount: amt,
        category: 'vendor',
        paymentMethod: payMethod,
        upiId: payUpi || vendor.upiId || '',
        paymentDate: today,
        paymentTime: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        notes: payNotes || `Manual Entry for Vendor: ${vendor.name}`,
        recordedBy: 'Admin (Vendor 360° Profile)',
      });

      setPayAmount('');
      setPayNotes('');
      setShowAddPaymentModal(false);
      if (onVendorUpdated) onVendorUpdated();
    } catch (err) {
      console.error('Failed to record vendor payment:', err);
      alert('Failed to record vendor payment. Please try again.');
    } finally {
      setPaySubmitting(false);
    }
  };

  const handlePrintStatement = () => {
    window.print();
  };

  return (
    <div className="w-full space-y-6">
      {/* =====================================================================
          1. HEADER BANNER & VENDOR ENTITY IDENTITY
          ===================================================================== */}
            <div className="bg-[#f7f9fc] border border-[#e3e8ee] p-5 sm:p-6 rounded-lg">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  {/* Entity Avatar */}
                    <div className="w-12 h-12 rounded-md bg-white border border-[#e3e8ee] flex items-center justify-center text-[#3c4257] shrink-0">
                      <Store className="w-5 h-5 text-[#635bff]" />
                    </div>

                    {/* Vendor Information */}
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                            <h1 className="text-xl font-semibold text-[#1a1f36] tracking-tight">
                              {vendor.name}
                            </h1>
                              <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 font-medium text-[11px] capitalize">
                                {vendor.category}
                              </span>
                                <span className="px-2 py-0.5 rounded bg-white text-[#4f566b] text-[11px] font-medium border border-[#e3e8ee] tabular-nums">
                                  {vendor.billsCount} Bills Logged
                                </span>
                              </div>

                                <p className="text-[12.5px] text-[#4f566b] flex flex-wrap items-center gap-3">
                                  {vendor.upiId && (
                                      <span className="inline-flex items-center gap-1 text-[#3c4257] font-mono">
                                        <CreditCard className="w-3.5 h-3.5 text-[#697386]" />
                                        <span>UPI: {vendor.upiId}</span>
                                      </span>
                )}
                                        <span className="text-[#697386] tabular-nums">
                                          Latest Bill: <strong className="font-medium text-[#1a1f36]">{vendor.latestPaymentDate}</strong>
                                        </span>
                                      </p>
                                    </div>
          </div>

                                {/* Action Buttons */}
                                <div className="flex flex-wrap items-center gap-2 self-stretch sm:self-auto justify-end">
                                  <button
                                    onClick={() => setShowAddPaymentModal(true)}
                                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white text-[12.5px] font-medium transition-colors"
                                  >
                                    <Plus className="w-4 h-4" />
                                    <span>Record Vendor Bill</span>
                                  </button>

                                  <button
                                    onClick={handlePrintStatement}
                                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-white hover:bg-[#edf1f7] text-[#3c4257] text-[12.5px] font-medium border border-[#d8dee4] transition-colors"
                                    title="Print Vendor Statement"
                                  >
                                    <Printer className="w-4 h-4 text-[#697386]" />
                                    <span className="hidden sm:inline">Print Slip</span>
                                  </button>
                                </div>
                              </div>
                            </div>

                            {/* =====================================================================
          2. PERIOD FILTER & FINANCIAL KPI METRICS
          ===================================================================== */}
                              <div className="space-y-3">
                                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                                    <span className="text-[12.5px] font-medium text-[#4f566b] flex items-center gap-1.5">
                                      <Filter className="w-3.5 h-3.5 text-[#697386]" />
                                      <span>Vendor Expense Period</span>
                                    </span>

                                    {/* Period Filter Buttons */}
                                      <div className="inline-flex p-0.5 rounded-md bg-[#f7f9fc] border border-[#e3e8ee] text-[#4f566b] text-[12px] font-medium">
                                        <button
                                          onClick={() => setPeriodFilter('all')}
                                          className={`px-3 py-1 rounded transition-colors ${periodFilter === 'all' ? 'bg-white text-[#1a1f36] shadow-[0_1px_1px_rgba(0,0,0,0.04)]' : 'hover:text-[#1a1f36]'}`}
                                        >
                                          All Time
                                        </button>
                                        <button
                                          onClick={() => setPeriodFilter('this_month')}
                                          className={`px-3 py-1 rounded transition-colors ${periodFilter === 'this_month' ? 'bg-white text-[#1a1f36] shadow-[0_1px_1px_rgba(0,0,0,0.04)]' : 'hover:text-[#1a1f36]'}`}
                                        >
                                          This Month
                                        </button>
                                        <button
                                          onClick={() => setPeriodFilter('last_month')}
                                          className={`px-3 py-1 rounded transition-colors ${periodFilter === 'last_month' ? 'bg-white text-[#1a1f36] shadow-[0_1px_1px_rgba(0,0,0,0.04)]' : 'hover:text-[#1a1f36]'}`}
                                        >
                                          Last Month
                                        </button>
                                        <button
                                          onClick={() => setPeriodFilter('this_week')}
                                          className={`px-3 py-1 rounded transition-colors ${periodFilter === 'this_week' ? 'bg-white text-[#1a1f36] shadow-[0_1px_1px_rgba(0,0,0,0.04)]' : 'hover:text-[#1a1f36]'}`}
                                        >
                                          This Week
                                        </button>
                                      </div>
                                    </div>

                                          {/* 4 Financial Summary Strip */}
                                          <div className="border border-[#e3e8ee] rounded-lg bg-white grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-[#e3e8ee]">
                                            <div className="p-4 space-y-1">
                                              <div className="text-[#4f566b] text-[12.5px] font-medium">Total paid to date</div>
                                              <div className="text-2xl font-semibold text-[#1a1f36] tabular-nums">
                                                ₹{totalPaidInPeriod.toLocaleString('en-IN')}
                                              </div>
                                              <p className="text-[12px] text-[#697386]">Across all sites</p>
                                            </div>

                                                <div className="p-4 space-y-1">
                                                  <div className="text-[#4f566b] text-[12.5px] font-medium">Total bills / receipts</div>
                                                  <div className="text-2xl font-semibold text-[#1a1f36] tabular-nums">
                                                    {filteredPayments.length}
                                                  </div>
                                                  <p className="text-[12px] text-[#697386]">OCR &amp; manual entries</p>
                                                </div>

                                                    <div className="p-4 space-y-1">
                                                      <div className="text-[#4f566b] text-[12.5px] font-medium">Average payout / bill</div>
                                                      <div className="text-2xl font-semibold text-[#1a1f36] tabular-nums">
                                                        ₹{avgBillAmount.toLocaleString('en-IN')}
                                                      </div>
                                                      <p className="text-[12px] text-[#697386]">Per receipt average</p>
                                                    </div>

                                                        <div className="p-4 space-y-1">
                                                          <div className="text-[#4f566b] text-[12.5px] font-medium">Latest bill date</div>
                                                          <div className="text-base font-semibold text-[#1a1f36] truncate tabular-nums pt-1">
                                                            {vendor.latestPaymentDate}
                                                          </div>
                                                            <p className="text-[12px] text-[#697386]">
                                                              Method: {(vendor.paymentMethod || 'gpay').toUpperCase()}
                                                            </p>
                                                        </div>
                                                      </div>
                                                    </div>

                                                    {/* =====================================================================
          3. INTERACTIVE TABS & CONTENT
          ===================================================================== */}
                                                          <div className="bg-white rounded-lg border border-[#e3e8ee] overflow-hidden">
                                                            <div className="border-b border-[#e3e8ee] px-6 bg-[#f7f9fc]">
                                                              <div className="flex items-center gap-6 text-[13px] font-medium overflow-x-auto">
                                                                <button
                                                                  onClick={() => setActiveTab('overview')}
                                                                  className={`py-3 border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap ${activeTab === 'overview'
                                                                    ? 'border-[#635bff] text-[#635bff]'
                                                                    : 'border-transparent text-[#4f566b] hover:text-[#1a1f36]'
                                                                    }`}
                                                                >
              <Building2 className="w-4 h-4" />
              <span>Overview &amp; Site Expenses ({siteBreakdown.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('payments')}
                                                                  className = {`py-3 border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap ${activeTab === 'payments'
                                                                        ? 'border-[#635bff] text-[#635bff]'
                                                                        : 'border-transparent text-[#4f566b] hover:text-[#1a1f36]'
                                                                    }`}
            >
                                                                <Receipt className="w-4 h-4" />
                                                                <span>Invoices &amp; Receipts ({filteredPayments.length})</span>
                                                              </button>

                                                              <button
                                                                onClick={() => setActiveTab('details')}
                                                                className={`py-3 border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap ${activeTab === 'details'
                                                                  ? 'border-[#635bff] text-[#635bff]'
                                                                  : 'border-transparent text-[#4f566b] hover:text-[#1a1f36]'
                                                                  }`}
                                                              >
              <CreditCard className="w-4 h-4" />
              <span>Bank &amp; Account Info</span>
            </button>
          </div>
        </div>

        {/* Tab Body */}
        <div className="p-6 space-y-6">
          {activeTab === 'overview' ? (
            /* TAB 1: OVERVIEW & SITE-WISE EXPENSES */
            <div className="space-y-5">
              <div>
                <h3 className="text-[15px] font-semibold text-[#1a1f36]">
                  Site-Wise Material &amp; Expense Allocation
                </h3>
                <p className="text-[12.5px] text-[#697386] mt-0.5">
                  Kaun-kaun se construction site par is vendor / thekedar ka kitna bill laga hai
                </p>
              </div>

              {siteBreakdown.length === 0 ? (
                <div className="p-8 text-center bg-[#f7f9fc] rounded-md border border-[#e3e8ee] text-[13px] text-[#697386]">
                  No site expenses logged for this vendor in the selected period.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {siteBreakdown.map((s) => (
                    <div
                      key={s.siteId}
                      className="p-4 rounded-md bg-white border border-[#e3e8ee] space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="text-[13.5px] font-semibold text-[#1a1f36]">{s.siteName}</h4>
                          <span className="text-[12px] text-[#697386] tabular-nums">
                            {s.count} bills ({s.pct}% of vendor total)
                          </span>
                        </div>
                        <span className="text-[14px] font-semibold text-[#1a1f36] tabular-nums">
                          ₹{s.amount.toLocaleString('en-IN')}
                        </span>
                      </div>

                      {/* Progress Bar */}
                      <div className="w-full bg-[#edf1f7] rounded-full h-1.5 overflow-hidden">
                        <div
                          className="bg-[#635bff] h-1.5 rounded-full transition-all"
                          style={{ width: `${s.pct}%` }}
                        />
                                                            </div>
                                                          </div>
                  ))}
                                                        </div>
              )}
                                                      </div>
                                                      ) : activeTab === 'payments' ? (
                                                      /* TAB 2: INVOICES & PAYMENT RECEIPTS */
                                                      <div className="space-y-4">
                                                        <div className="flex items-center justify-between">
                                                          <div>
                                                              <h3 className="text-[15px] font-semibold text-[#1a1f36]">
                                                                Vendor Payment Receipts Log
                                                              </h3>
                                                                <p className="text-[12.5px] text-[#697386] mt-0.5">
                                                                  Kab-kab kitne paise kis bill / receipt par diye gaye hain
                                                                </p>
                                                              </div>

                                                              <button
                                                                onClick={() => setShowAddPaymentModal(true)}
                                                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white font-medium text-[12.5px] transition-colors"
                                                              >
                                                                <Plus className="w-3.5 h-3.5" />
                                                                <span>Record Payment</span>
                                                              </button>
                                                          </div>

                                                          {filteredPayments.length === 0 ? (
                                                              <div className="p-12 text-center bg-[#f7f9fc] rounded-md border border-[#e3e8ee] text-[13px] text-[#697386] space-y-2">
                                                                <Receipt className="w-7 h-7 text-[#8792a2] mx-auto" />
                                                                <p className="font-medium text-[#1a1f36]">No payment receipts logged for this vendor in this period.</p>
                                                              </div>
                                                              ) : (
                                                                <div className="border border-[#e3e8ee] rounded-md divide-y divide-[#e3e8ee]">
                                                                  {filteredPayments.map((p) => (
                                                                    <div
                                                                      key={p.id}
                                                                      className="p-4 bg-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 hover:bg-[#fafbfc] transition-colors"
                                                                    >
                                                                      <div className="flex items-start gap-3.5">
                                                                        {p.receiptPhotoUrl ? (
                                                                          <button
                                                                            onClick={() => setPreviewReceiptUrl(p.receiptPhotoUrl || null)}
                                                                            className="w-11 h-11 rounded-md overflow-hidden border border-[#e3e8ee] bg-[#f7f9fc] shrink-0 relative group"
                                                                            title="Click to view full receipt screenshot"
                                                                          >
                                                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                                                            <img src={p.receiptPhotoUrl} alt="Receipt" className="w-full h-full object-cover" />
                                                                            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity">
                                                                              <ExternalLink className="w-3.5 h-3.5" />
                                                                            </div>
                                                                          </button>
                                                                        ) : (
                                                                            <div className="w-11 h-11 rounded-md bg-[#f7f9fc] border border-[#e3e8ee] flex items-center justify-center text-[#4f566b] font-semibold text-[13px] shrink-0">
                                                                              ₹
                                                                            </div>
                        )}

                                                                            <div>
                                                                              <div className="flex items-center gap-2">
                                                                                  <span className="font-semibold text-[14px] text-[#1a1f36] tabular-nums">
                                                                                    ₹{p.amount.toLocaleString('en-IN')}
                                                                                  </span>
                                                                                    <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-amber-50 text-amber-800">
                                                                                      Vendor / Material
                                                                                    </span>
                                                                                      <span className="px-2 py-0.5 rounded bg-[#f7f9fc] text-[#4f566b] text-[11px] font-medium border border-[#e3e8ee]">
                                                                                        {(p.paymentMethod || 'gpay').toUpperCase()}
                                                                                      </span>
                                                                                    </div>

                                                                                      <div className="text-[12px] text-[#697386] mt-1 space-y-0.5">
                                                                                        {p.upiId && (
                                                                                            <p className="text-[#3c4257] font-mono text-[11.5px]">
                                                                                              UPI Handle: {p.upiId}
                                                                                            </p>
                            )}
                                                                                              {p.notes && <p className="text-[#4f566b]">&ldquo;{p.notes}&rdquo;</p>}
                                                                                              <p className="text-[11px] text-[#8792a2]">
                                                                                                Recorded via {p.recordedBy || 'WhatsApp AI OCR'}
                                                                                              </p>
                                                                                            </div>
                                                                                          </div>
                      </div>

                                                                                          <div className="text-left sm:text-right shrink-0 tabular-nums">
                                                                                            <span className="text-[13px] font-medium text-[#1a1f36] block">
                                                                                              {p.paymentDate}
                                                                                            </span>
                                                                                              <span className="text-[11.5px] text-[#697386] font-mono block">
                                                                                                {p.paymentTime || 'Recorded'}
                                                                                              </span>
                                                                                          </div>
                                                                                      </div>
                  ))}
                                                                                    </div>
              )}
                                                                                  </div>
                                                                                  ) : (
                                                                                  /* TAB 3: DETAILS & BANK INFO */
                                                                                  <div className="space-y-4">
                                                                                    <div>
                                                                                        <h3 className="text-[15px] font-semibold text-[#1a1f36]">
                                                                                          Vendor Account &amp; Entity Summary
                                                                                        </h3>
                                                                                          <p className="text-[12.5px] text-[#697386] mt-0.5">
                                                                                            Automatic profile details extracted from payment receipts and bills
                                                                                          </p>
                                                                                        </div>

                                                                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[13px]">
                                                                                              <div className="p-4 rounded-md bg-[#f7f9fc] border border-[#e3e8ee] space-y-1">
                                                                                                <span className="text-[#697386] block text-[11.5px]">Entity / Business Name</span>
                                                                                                <span className="text-[14px] font-semibold text-[#1a1f36]">{vendor.name}</span>
                                                                                              </div>

                                                                                                <div className="p-4 rounded-md bg-[#f7f9fc] border border-[#e3e8ee] space-y-1">
                                                                                                  <span className="text-[#697386] block text-[11.5px]">Category</span>
                                                                                                  <span className="text-[14px] font-semibold text-[#1a1f36] capitalize">{vendor.category}</span>
                                                                                                </div>

                                                                                                  <div className="p-4 rounded-md bg-[#f7f9fc] border border-[#e3e8ee] space-y-1">
                                                                                                    <span className="text-[#697386] block text-[11.5px]">Latest UPI Handle</span>
                                                                                                    <span className="text-[13.5px] font-mono font-medium text-[#1a1f36]">{vendor.upiId || 'Direct Bank / QR Transfer'}</span>
                                                                                                  </div>

                                                                                                    <div className="p-4 rounded-md bg-[#f7f9fc] border border-[#e3e8ee] space-y-1">
                                                                                                      <span className="text-[#697386] block text-[11.5px]">Total Transactions Count</span>
                                                                                                      <span className="text-[14px] font-semibold text-[#1a1f36] tabular-nums">{vendor.billsCount} Invoices Processed</span>
                                                                                                    </div>
                                                                                                  </div>
                                                                                                </div>
          )}
                                                                                              </div>
                                                                                            </div>

                                                                                            {/* =====================================================================
          MODAL: QUICK RECORD VENDOR PAYMENT
          ===================================================================== */}
                                                                                            {showAddPaymentModal && (
                                                                                                    <div className="fixed inset-0 z-50 bg-[#1a1f36]/40 backdrop-blur-[2px] flex items-center justify-center p-4">
                                                                                                      <div className="max-w-md w-full bg-white rounded-lg p-6 shadow-[0_15px_35px_rgba(60,66,87,0.12),0_5px_15px_rgba(0,0,0,0.06)] border border-[#e3e8ee] space-y-4">
                                                                                                        <div className="flex items-center justify-between border-b border-[#e3e8ee] pb-3">
                                                                                                          <div>
                                                                                                              <h3 className="text-base font-semibold text-[#1a1f36]">
                                                                                                                Record Vendor Payment
                                                                                                              </h3>
                                                                                                              <p className="text-[12px] text-[#697386]">Record bill payment to {vendor.name}</p>
                                                                                                          </div>
                                                                                                          <button
                                                                                                            onClick={() => setShowAddPaymentModal(false)}
                                                                                                            className="text-[#697386] hover:text-[#1a1f36] text-[12.5px] font-medium"
                                                                                                          >
                                                                                                            Cancel
                                                                                                          </button>
                                                                                                        </div>

                                                                                                          <form onSubmit={handleRecordPayment} className="space-y-3.5 text-[13px]">
                                                                                                            <div>
                                                                                                              <label className="text-[#3c4257] font-medium text-[12.5px] block mb-1">Amount (₹) *</label>
                                                                                                              <input
                                                                                                                type="number"
                                                                                                                required
                                                                                                                placeholder="e.g. 50000"
                                                                                                                value={payAmount}
                                                                                                                onChange={(e) => setPayAmount(e.target.value)}
                                                                                                                className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[14px] font-semibold text-[#1a1f36] focus:outline-none focus:border-[#635bff] tabular-nums"
                                                                                                              />
                                                                                                            </div>

                                                                                                            <div className="grid grid-cols-2 gap-3">
                                                                                                              <div>
                                                                                                                <label className="text-[#3c4257] font-medium text-[12.5px] block mb-1">Payment Method</label>
                                                                                                                <select
                                                                                                                  value={payMethod}
                                                                                                                  onChange={(e: any) => setPayMethod(e.target.value)}
                                                                                                                  className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                                                                                                                >
                                                                                                                  <option value="gpay">GPay / Google Pay</option>
                                                                                                                  <option value="phonepe">PhonePe</option>
                                                                                                                  <option value="paytm">Paytm</option>
                                                                                                                  <option value="bank_transfer">Bank Transfer</option>
                                                                                                                  <option value="cash">Cash (Nagad)</option>
                                                                                                                </select>
                                                                                                              </div>

                                                                                                              <div>
                                                                                                                <label className="text-[#3c4257] font-medium text-[12.5px] block mb-1">UPI ID (Optional)</label>
                                                                                                                <input
                                                                                                                  type="text"
                                                                                                                  placeholder="e.g. vendor@upi"
                                                                                                                  value={payUpi}
                                                                                                                  onChange={(e) => setPayUpi(e.target.value)}
                                                                                                                  className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                                                                                                                />
                                                                                                              </div>
                                                                                                            </div>

                                                                                                            <div>
                                                                                                              <label className="text-[#3c4257] font-medium text-[12.5px] block mb-1">Notes / Material Description</label>
                                                                                                              <input
                                                                                                                type="text"
                                                                                                                placeholder="e.g. Cement 50 bags / Steel supply"
                                                                                                                value={payNotes}
                                                                                                                onChange={(e) => setPayNotes(e.target.value)}
                                                                                                                className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                                                                                                              />
                                                                                                            </div>

                                                                                                            <div className="pt-2">
                                                                                                              <button
                                                                                                                type="submit"
                                                                                                                disabled={paySubmitting}
                                                                                                                className="w-full py-2 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white font-medium text-[13px] transition-colors disabled:opacity-50"
                                                                                                              >
                                                                                                                {paySubmitting ? 'Saving...' : 'Confirm & Save to Vendor Ledger'}
                                                                                                              </button>
                                                                                                            </div>
                                                                                                          </form>
                                                                                                      </div>
                                                                                                    </div>
      )}

                                                                                                    {/* =====================================================================
          MODAL: RECEIPT SCREENSHOT ZOOM
          ===================================================================== */}
                                                                                                    {previewReceiptUrl && (
                                                                                                            <div className="fixed inset-0 z-50 bg-[#1a1f36]/60 backdrop-blur-[2px] flex items-center justify-center p-4">
                                                                                                              <div className="max-w-lg w-full bg-white rounded-lg p-4 shadow-xl border border-[#e3e8ee] space-y-3">
                                                                                                                <div className="flex items-center justify-between border-b border-[#e3e8ee] pb-2">
                                                                                                                  <span className="text-[13px] font-semibold text-[#1a1f36]">Vendor Bill Screenshot Proof</span>
                                                                                                                  <button
                                                                                                                    onClick={() => setPreviewReceiptUrl(null)}
                                                                                                                    className="p-1 rounded-md text-[#697386] hover:bg-[#f7f9fc]"
                                                                                                                  >
                                                                                                                    <X className="w-4 h-4" />
                                                                                                                  </button>
                                                                                                                </div>
                                                                                                                  <div className="rounded-md overflow-hidden max-h-[70vh] bg-[#f7f9fc] flex items-center justify-center">
                                                                                                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                                                                                                    <img src={previewReceiptUrl} alt="Vendor Receipt" className="max-h-[70vh] object-contain w-full" />
                                                                                                                  </div>
                                                                                                                </div>
                                                                                                              </div>
      )}
                                                                                                            </div>
                                                                                                            );
}
