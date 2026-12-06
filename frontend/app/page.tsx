import React from 'react';
import Link from 'next/link';
import {
  HardHat,
  Activity,
  LayoutDashboard,
  Users,
  Building2,
  ArrowRight,
  CalendarCheck,
} from 'lucide-react';

export default function Home() {
  return (
      <div className="flex-1 flex flex-col justify-center items-center px-4 sm:px-8 py-12 bg-white">
        {/* Container */}
          <div className="max-w-4xl w-full space-y-10">
            {/* Status Pill Badge */}
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-[#f7f9fc] border border-[#e3e8ee] text-[12px] font-medium text-[#4f566b]">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                <span>Stage 4 System Live: Meta WhatsApp Webhooks &amp; SFace AI Ready</span>
              </div>

              {/* Hero Branding */}
                  <div className="space-y-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-[#1a1f36] text-white flex items-center justify-center">
                        <HardHat className="w-5 h-5" />
                      </div>
                      <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#1a1f36]">
                        Averox AI
                      </h1>
                    </div>
                      <p className="text-lg font-medium text-[#3c4257]">
                        Construction Workforce OS &amp; WhatsApp Attendance Engine
                      </p>
                      <p className="max-w-2xl text-[14px] text-[#4f566b] leading-relaxed">
                        Autonomous multi-site attendance platform powered by multi-site checkin checkout QR scan mechanism and continuous time-slab Hajri calculation.
                      </p>
                  </div>

                    {/* Direct Links */}
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                      <Link
                        href="/dashboard"
                        className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white font-medium text-[13.5px] transition-colors"
                      >
                        <LayoutDashboard className="w-4 h-4" />
                        <span>Open Contractor Dashboard</span>
                        <ArrowRight className="w-4 h-4" />
                      </Link>

                      <Link
                        href="/test-whatsapp"
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-white hover:bg-[#f7f9fc] border border-[#d8dee4] text-[#3c4257] font-medium text-[13.5px] shadow-[0_1px_1px_rgba(0,0,0,0.03)] transition-colors"
                      >
                        <Activity className="w-4 h-4 text-[#697386]" />
                        <span>AI Diagnostics</span>
                      </Link>
                    </div>

                      {/* Shortcut Grid */}
                      <div className="border border-[#e3e8ee] rounded-lg grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#e3e8ee] bg-white">
                        <Link
                          href="/dashboard"
                          className="p-5 hover:bg-[#fafbfc] transition-colors block"
                        >
                          <LayoutDashboard className="w-4 h-4 text-[#635bff] mb-3" />
                          <h3 className="text-[13.5px] font-semibold text-[#1a1f36]">Owner Dashboard</h3>
                          <p className="text-[12.5px] text-[#697386] mt-1">Live today summary &amp; site breakdown</p>
                        </Link>

                        <Link
                          href="/attendance"
                          className="p-5 hover:bg-[#fafbfc] transition-colors block"
                        >
                          <CalendarCheck className="w-4 h-4 text-[#635bff] mb-3" />
                          <h3 className="text-[13.5px] font-semibold text-[#1a1f36]">Attendance Log</h3>
                          <p className="text-[12.5px] text-[#697386] mt-1">Time-slab Hajri breakdown (1.0 - 3.0)</p>
                        </Link>

                        <Link
                          href="/workers"
                          className="p-5 hover:bg-[#fafbfc] transition-colors block"
                        >
                          <Users className="w-4 h-4 text-[#635bff] mb-3" />
                          <h3 className="text-[13.5px] font-semibold text-[#1a1f36]">Workers Registry</h3>
                          <p className="text-[12.5px] text-[#697386] mt-1">1-Click SFace AI face photo enrollment</p>
                        </Link>

                        <Link
                          href="/sites"
                          className="p-5 hover:bg-[#fafbfc] transition-colors block"
                        >
                          <Building2 className="w-4 h-4 text-[#635bff] mb-3" />
                          <h3 className="text-[13.5px] font-semibold text-[#1a1f36]">Sites &amp; Projects</h3>
                          <p className="text-[12.5px] text-[#697386] mt-1">Multi-site construction allocation</p>
                        </Link>
                      </div>
                    </div>
                  </div>
                  );
}
