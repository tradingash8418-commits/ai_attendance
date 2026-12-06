'use client';

import React from 'react';
import SiteBudgetAnalysis from '@/components/SiteBudgetAnalysis';

export default function SiteBudgetPage() {
  return (
    <div className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-8 space-y-6">
      {/* Top Header */}
      <div className="border-b border-[#e3e8ee] pb-4">
        <h1 className="text-2xl font-semibold text-[#1a1f36] tracking-tight">
          Site Budget &amp; Cash P&amp;L Analysis
        </h1>
        <p className="text-[13px] text-[#4f566b] mt-0.5">
          Construction financials, milestone collections, and cash flow forecasting
        </p>
      </div>

      <SiteBudgetAnalysis />
    </div>
  );
}
