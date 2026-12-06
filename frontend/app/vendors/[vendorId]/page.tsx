'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Store } from 'lucide-react';
import { VendorsService, VendorSummary } from '@/services/vendors.service';
import VendorProfileDossier from '@/components/VendorProfileDossier';

export default function VendorDetailPage() {
  const params = useParams();
  const vendorId = params?.vendorId as string;

  const [vendor, setVendor] = useState<VendorSummary | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const loadVendor = useCallback(async () => {
    if (!vendorId) return;
    setLoading(true);
    try {
      const vendorData = await VendorsService.getVendorById(vendorId);
      setVendor(vendorData);
    } catch (err) {
      console.error('Failed to load vendor profile:', err);
    } finally {
      setLoading(false);
    }
  }, [vendorId]);

  useEffect(() => {
    loadVendor();
  }, [loadVendor]);

  return (
      <div className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-6 space-y-6">
        {/* Top Navigation */}
        <div className="flex items-center justify-between">
          <Link
            href="/vendors"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white border border-[#d8dee4] text-[12.5px] font-medium text-[#3c4257] hover:text-[#1a1f36] hover:bg-[#f7f9fc] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Vendors Directory</span>
          </Link>
        </div>

        {loading ? (
            <div className="py-24 text-center text-[13px] text-[#697386]">
              Loading vendor profile...
            </div>
            ) : !vendor ? (
                <div className="border border-[#e3e8ee] rounded-lg bg-white p-12 text-center space-y-3">
                  <Store className="w-8 h-8 text-[#8792a2] mx-auto" />
                  <p className="text-[15px] font-semibold text-[#1a1f36]">Vendor record not found</p>
                  <p className="text-[13px] text-[#697386]">
                    The requested vendor profile could not be found or has no recorded payments.
                  </p>
                  <Link
                    href="/vendors"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white font-medium text-[13px] transition-colors"
                  >
                    <span>Go to Vendors Directory</span>
                  </Link>
                </div>
                ) : (
                <VendorProfileDossier
                  vendor={vendor}
                  onVendorUpdated={loadVendor}
                />
      )}
            </div>
            );
}
