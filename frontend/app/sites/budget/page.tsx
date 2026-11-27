'use client';

import React from 'react';
import SiteBudgetAnalysis from '@/components/SiteBudgetAnalysis';

export default function SiteBudgetPage() {
  return (
    <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Top Header */}
      <div>
        <span className="text-xs font-bold text-blue-600 uppercase tracking-wider">
          Construction Financials &amp; Cash Flow
        </span>
        <h1 className="text-2xl font-extrabold text-slate-900">
          Site Budget &amp; Cash P&amp;L Analysis
        </h1>
      </div>

      <SiteBudgetAnalysis />
    </div>
  );
}
