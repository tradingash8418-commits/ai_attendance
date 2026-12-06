'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import {
  Store,
  Plus,
  Search,
  Eye,
  CheckCircle,
} from 'lucide-react';
import { VendorsService, VendorSummary } from '@/services/vendors.service';
import { PaymentLedgerService } from '@/services/payment-ledger.service';
import { getTodayDateString } from '@/lib/formatters';

export default function VendorsPage() {
  const [vendors, setVendors] = useState<VendorSummary[]>([]);
  const [totalVendorPaidAll, setTotalVendorPaidAll] = useState<number>(0);
  const [totalBillsAll, setTotalBillsAll] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'material' | 'thekedar' | 'transport'>('all');

  // Quick Add Vendor Payment Modal State
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [vendorName, setVendorName] = useState<string>('');
  const [payAmount, setPayAmount] = useState<string>('');
  const [payMethod, setPayMethod] = useState<'gpay' | 'phonepe' | 'paytm' | 'bank_transfer' | 'cash'>('gpay');
  const [payUpi, setPayUpi] = useState<string>('');
  const [payNotes, setPayNotes] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  const today = getTodayDateString();

  const loadVendors = useCallback(async () => {
    setLoading(true);
    try {
      const data = await VendorsService.getVendorsSummary();
      setVendors(data.vendors);
      setTotalVendorPaidAll(data.totalVendorPaidAll);
      setTotalBillsAll(data.totalBillsAll);
    } catch (err) {
      console.error('Failed to load vendors:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadVendors();
  }, [loadVendors]);

  const handleCreateVendorPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendorName.trim()) return;
    const amt = parseFloat(payAmount);
    if (isNaN(amt) || amt <= 0) return;

    setSubmitting(true);
    try {
      await PaymentLedgerService.recordPayment({
        paidTo: vendorName.trim(),
        amount: amt,
        category: 'vendor',
        paymentMethod: payMethod,
        upiId: payUpi.trim(),
        paymentDate: today,
        paymentTime: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        notes: payNotes.trim() || `Manual Entry for Vendor: ${vendorName.trim()}`,
        recordedBy: 'Admin (Vendors Directory)',
      });

      setSuccessNotice(`Payment of ₹${amt.toLocaleString('en-IN')} recorded for ${vendorName.trim()}!`);
      setVendorName('');
      setPayAmount('');
      setPayUpi('');
      setPayNotes('');
      setShowAddModal(false);
      await loadVendors();
    } catch (err) {
      console.error('Failed to record vendor payment:', err);
      alert('Failed to record vendor payment.');
    } finally {
      setSubmitting(false);
    }
  };

  const materialCount = useMemo(
    () => vendors.filter((v) => v.category === 'material' || v.category === 'general').length,
    [vendors]
  );
  const thekedarCount = useMemo(
    () => vendors.filter((v) => v.category === 'thekedar').length,
    [vendors]
  );
  const transportCount = useMemo(
    () => vendors.filter((v) => v.category === 'transport').length,
    [vendors]
  );

  const filteredVendors = useMemo(() => {
    return vendors.filter((v) => {
      const term = searchTerm.toLowerCase();
      const matchesSearch =
        v.name.toLowerCase().includes(term) ||
        (v.upiId && v.upiId.toLowerCase().includes(term)) ||
        (v.notes && v.notes.toLowerCase().includes(term));

      if (!matchesSearch) return false;

      if (categoryFilter === 'material') {
        return v.category === 'material' || v.category === 'general';
      }
      if (categoryFilter === 'thekedar') {
        return v.category === 'thekedar';
      }
      if (categoryFilter === 'transport') {
        return v.category === 'transport';
      }
      return true;
    });
  }, [vendors, searchTerm, categoryFilter]);

  const avgPayoutPerVendor = vendors.length > 0 ? Math.round(totalVendorPaidAll / vendors.length) : 0;

  return (
      <div className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-8 space-y-6">
        {/* Top Header */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-[#e3e8ee] pb-4">
            <div>
                <h1 className="text-2xl font-semibold text-[#1a1f36] tracking-tight">
                  Vendors &amp; Suppliers ({vendors.length})
                </h1>
                <p className="text-[13px] text-[#4f566b] mt-0.5">
                  Material suppliers, subcontractors, and payment records
                </p>
            </div>

            <button
              onClick={() => setShowAddModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white font-medium text-[13px] transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Record Vendor Bill</span>
            </button>
          </div>

          {successNotice && (
              <div className="p-3.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-[13px] font-medium flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{successNotice}</span>
              </div>
      )}

                  {/* Top KPI Summary Strip */}
                  <div className="border border-[#e3e8ee] rounded-lg bg-white grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#e3e8ee]">
                    <div className="p-4 space-y-1">
                      <div className="text-[#4f566b] text-[12.5px] font-medium">Total vendors</div>
                      <div className="text-2xl font-semibold text-[#1a1f36] tabular-nums">{vendors.length}</div>
                      <p className="text-[12px] text-[#697386]">Active suppliers &amp; thekedars</p>
                    </div>

                      <div className="p-4 space-y-1">
                        <div className="text-[#4f566b] text-[12.5px] font-medium">Total vendor paid</div>
                        <div className="text-2xl font-semibold text-[#1a1f36] tabular-nums">₹{totalVendorPaidAll.toLocaleString('en-IN')}</div>
                        <p className="text-[12px] text-[#697386]">Material &amp; expenses done</p>
                      </div>

                        <div className="p-4 space-y-1">
                          <div className="text-[#4f566b] text-[12.5px] font-medium">Total bills logged</div>
                          <div className="text-2xl font-semibold text-[#1a1f36] tabular-nums">{totalBillsAll}</div>
                          <p className="text-[12px] text-[#697386]">Invoices &amp; receipts</p>
                        </div>

                          <div className="p-4 space-y-1">
                            <div className="text-[#4f566b] text-[12.5px] font-medium">Average payout / vendor</div>
                            <div className="text-2xl font-semibold text-[#1a1f36] tabular-nums">₹{avgPayoutPerVendor.toLocaleString('en-IN')}</div>
                            <p className="text-[12px] text-[#697386]">Per vendor average</p>
                          </div>
                        </div>

                        {/* Filter Tabs & Search Bar */}
                          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 border-b border-[#e3e8ee] pb-3">
                            {/* Category Filter Tabs */}
                              <div className="flex items-center gap-5 overflow-x-auto text-[13px] font-medium">
                                <button
                                  onClick={() => setCategoryFilter('all')}
            className={`pb-1.5 border-b-2 transition-colors whitespace-nowrap ${categoryFilter === 'all'
                                      ? 'border-[#635bff] text-[#635bff]'
                                      : 'border-transparent text-[#4f566b] hover:text-[#1a1f36]'
                                    }`}
                                >
                                  All Vendors ({vendors.length})
                                </button>
                                <button
                                  onClick={() => setCategoryFilter('material')}
            className={`pb-1.5 border-b-2 transition-colors whitespace-nowrap ${categoryFilter === 'material'
                                      ? 'border-[#635bff] text-[#635bff]'
                                      : 'border-transparent text-[#4f566b] hover:text-[#1a1f36]'
                                    }`}
                                >
                                  Material &amp; Hardware ({materialCount})
                                </button>
                                <button
                                  onClick={() => setCategoryFilter('thekedar')}
            className={`pb-1.5 border-b-2 transition-colors whitespace-nowrap ${categoryFilter === 'thekedar'
                                      ? 'border-[#635bff] text-[#635bff]'
                                      : 'border-transparent text-[#4f566b] hover:text-[#1a1f36]'
                                    }`}
                                >
                                  Subcontractors / Thekedar ({thekedarCount})
                                </button>
                                <button
                                  onClick={() => setCategoryFilter('transport')}
            className={`pb-1.5 border-b-2 transition-colors whitespace-nowrap ${categoryFilter === 'transport'
                                      ? 'border-[#635bff] text-[#635bff]'
                                      : 'border-transparent text-[#4f566b] hover:text-[#1a1f36]'
                                    }`}
                                >
                                  Transport &amp; Vehicles ({transportCount})
                                </button>
                              </div>

                              {/* Search Input */}
                                <div className="relative max-w-xs w-full">
                                  <Search className="w-4 h-4 text-[#8792a2] absolute left-3 top-2.5" />
                                  <input
                                    type="text"
                                    placeholder="Search vendor name, UPI, notes..."
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    className="w-full pl-9 pr-3 py-1.5 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] placeholder-[#8792a2] text-[13px] focus:outline-none focus:border-[#635bff]"
                                  />
                                </div>
                              </div>

                              {/* Vendors Cards Grid */}
                              {loading ? (
        <div className="py-16 text-center text-[13px] text-[#697386]">Loading vendor directory...</div>
                              ) : filteredVendors.length === 0 ? (
                                    <div className="border border-[#e3e8ee] rounded-lg bg-white p-12 text-center space-y-2">
                                      <Store className="w-8 h-8 text-[#8792a2] mx-auto" />
                                      <p className="text-[14px] font-semibold text-[#1a1f36]">No vendors found</p>
                                      <p className="text-[13px] text-[#697386]">
                                        Send WhatsApp payment screenshots with caption &quot;v&quot; or click &quot;Record Vendor Bill&quot; to add vendors.
                                      </p>
                                    </div>
                                    ) : (
                                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                      {filteredVendors.map((vendor) => (
                                        <div
                                          key={vendor.id}
                                          className="border border-[#e3e8ee] rounded-lg bg-white p-5 flex flex-col justify-between gap-4 hover:border-[#cbd5e1] transition-colors"
                                        >
                                          {/* Top Vendor Entity Header */}
                                          <div className="flex items-start justify-between gap-3">
                                                <div className="flex items-center gap-3 min-w-0">
                                                  <div className="w-10 h-10 rounded-md bg-[#f7f9fc] border border-[#e3e8ee] flex items-center justify-center text-[#3c4257] font-semibold text-[14px] shrink-0">
                                                    {vendor.name.charAt(0)}
                                                  </div>

                                                      <div className="min-w-0">
                                                        <h3 className="text-[14.5px] font-semibold text-[#1a1f36] truncate">
                                                          {vendor.name}
                                                        </h3>
                                                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                                            <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 text-[11px] font-medium capitalize">
                                                              {vendor.category}
                                                            </span>
                                                              <span className="px-2 py-0.5 rounded bg-[#f7f9fc] text-[#4f566b] text-[11px] font-medium border border-[#e3e8ee] tabular-nums">
                                                                {vendor.billsCount} Bills
                                                              </span>
                                                            </div>
                                                        </div>
                                                      </div>
                                                  </div>

                                                  {/* UPI & Payment info */}
                                                    <div className="px-3 py-2.5 rounded-md bg-[#f7f9fc] border border-[#e3e8ee] space-y-1 text-[12px]">
                                                      {vendor.upiId ? (
                                                          <div className="flex items-center justify-between gap-2">
                                                            <span className="text-[#697386]">UPI Handle</span>
                                                            <span className="font-mono font-medium text-[#3c4257] truncate max-w-[160px]">{vendor.upiId}</span>
                                                          </div>
                                                          ) : (
                                                            <div className="flex items-center justify-between gap-2">
                                                              <span className="text-[#697386]">Payment Method</span>
                                                              <span className="font-medium text-[#3c4257] uppercase">{vendor.paymentMethod || 'Direct'}</span>
                                                            </div>
                )}
                                                              <div className="flex items-center justify-between gap-2">
                                                                <span className="text-[#697386]">Latest Payment</span>
                                                                <span className="text-[#3c4257] font-medium tabular-nums">{vendor.latestPaymentDate}</span>
                                                              </div>
                                                            </div>

                                                            {/* Financial Snapshot */}
                                                                <div className="flex items-center justify-between text-[13px] pt-1">
                                                                  <span className="text-[#4f566b] font-medium">Total paid to date</span>
                                                                  <span className="text-base font-semibold text-[#1a1f36] tabular-nums">
                                                                    ₹{vendor.totalPaid.toLocaleString('en-IN')}
                                                                  </span>
                                                                </div>

                                                                {/* Card Action: View Details */}
                                                                  <div className="pt-3 border-t border-[#e3e8ee]">
                                                                    <Link
                                                                      href={`/vendors/${vendor.id}`}
                                                                      className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 rounded-md bg-white hover:bg-[#f7f9fc] border border-[#d8dee4] text-[#3c4257] font-medium transition-colors text-[12.5px]"
                                                                    >
                                                                      <Eye className="w-3.5 h-3.5 text-[#697386]" />
                                                                      <span>View Details</span>
                                                                    </Link>
                                                                  </div>
                                                                </div>
          ))}
                                                            </div>
      )}

                                                            {/* Add Vendor Payment Modal */}
                                                            {showAddModal && (
                                                                    <div className="fixed inset-0 z-50 bg-[#1a1f36]/40 backdrop-blur-[2px] flex items-center justify-center p-4">
                                                                      <div className="max-w-md w-full bg-white rounded-lg p-6 shadow-[0_15px_35px_rgba(60,66,87,0.12),0_5px_15px_rgba(0,0,0,0.06)] border border-[#e3e8ee] space-y-4">
                                                                        <div className="flex items-center justify-between border-b border-[#e3e8ee] pb-3">
                                                                          <div>
                                                                              <h3 className="text-base font-semibold text-[#1a1f36]">
                                                                                Record Vendor / Material Bill
                                                                              </h3>
                                                                              <p className="text-[12px] text-[#697386]">Record bill or invoice payment to vendor</p>
                                                                          </div>
                                                                          <button
                                                                            onClick={() => setShowAddModal(false)}
                                                                            className="text-[#697386] hover:text-[#1a1f36] text-[12.5px] font-medium"
                                                                          >
                                                                            Cancel
                                                                          </button>
                                                                        </div>

                                                                          <form onSubmit={handleCreateVendorPayment} className="space-y-3.5 text-[13px]">
                                                                            <div>
                                                                              <label className="text-[#3c4257] font-medium text-[12.5px] block mb-1">Vendor / Supplier Name *</label>
                                                                              <input
                                                                                type="text"
                                                                                required
                                                                                placeholder="e.g. Sri Cements / Dinesh Bhai"
                                                                                value={vendorName}
                                                                                onChange={(e) => setVendorName(e.target.value)}
                                                                                className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                                                                              />
                                                                            </div>

                                                                            <div>
                                                                              <label className="text-[#3c4257] font-medium text-[12.5px] block mb-1">Amount (₹) *</label>
                                                                              <input
                                                                                type="number"
                                                                                required
                                                                                placeholder="e.g. 45000"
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
                                                                              <label className="text-[#3c4257] font-medium text-[12.5px] block mb-1">Notes / Description</label>
                                                                              <input
                                                                                type="text"
                                                                                placeholder="e.g. Sand 2 dumpers / Steel rods"
                                                                                value={payNotes}
                                                                                onChange={(e) => setPayNotes(e.target.value)}
                                                                                className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                                                                              />
                                                                            </div>

                                                                            <div className="pt-2">
                                                                              <button
                                                                                type="submit"
                                                                                disabled={submitting}
                                                                                className="w-full py-2 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white font-medium text-[13px] transition-colors disabled:opacity-50"
                                                                              >
                                                                                {submitting ? 'Recording...' : 'Confirm & Save to Vendor Ledger'}
                                                                              </button>
                                                                            </div>
                                                                          </form>
                                                                      </div>
                                                                    </div>
      )}
                                                                  </div>
                                                                  );
}
