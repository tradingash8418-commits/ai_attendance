import React from 'react';
import Link from 'next/link';
import { Activity, ArrowLeft, ShieldCheck, Server, Key, Terminal } from 'lucide-react';
import { getFirebaseConfig, isFirebaseConfigured } from '@/config/firebase.config';
import { StatusCard } from '@/components/StatusCard';
import type { SystemStatus } from '@/types';

export default function StatusPage() {
  const config = getFirebaseConfig();
  const configured = isFirebaseConfigured();

  const status: SystemStatus = {
    frontendConnected: true,
    firebaseConfigured: configured || Boolean(config.apiKey),
    environmentLoaded: Boolean(config.apiKey),
    emulatorActive: config.useEmulator,
    environmentName: process.env.NODE_ENV || 'development',
  };

  return (
      <div className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-8 py-8 space-y-6">
        {/* Header & Navigation */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#e3e8ee] pb-4">
            <div>
              <h1 className="text-2xl font-semibold text-[#1a1f36] tracking-tight">System Status</h1>
              <p className="text-[13px] text-[#4f566b] mt-0.5">System health &amp; runtime diagnostics</p>
            </div>

            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#3c4257] hover:text-[#1a1f36] px-3 py-1.5 rounded-md bg-white border border-[#d8dee4] hover:bg-[#f7f9fc] transition-colors w-fit"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Home</span>
            </Link>
          </div>

          {/* Grid of Status Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <StatusCard
                title="Frontend Application"
                statusText={status.frontendConnected ? 'Connected' : 'Disconnected'}
                isOk={status.frontendConnected}
                description="Next.js App Router client engine initialized and responsive."
              />

              <StatusCard
                title="Firebase Configuration"
                statusText={status.environmentLoaded ? 'Loaded' : 'Missing Configuration'}
                isOk={status.environmentLoaded}
                description={
                  status.environmentLoaded
                    ? 'Environment variables detected safely (Secrets hidden).'
                    : 'Please configure environment variables in .env.local'
                }
              />
            </div>

            {/* Configuration Details Panel (Non-sensitive) */}
                <div className="p-5 rounded-lg bg-white border border-[#e3e8ee] space-y-5">
                  <div className="flex items-center gap-3 border-b border-[#e3e8ee] pb-3.5">
                    <Server className="w-4 h-4 text-[#697386]" />
                    <div>
                        <h2 className="text-[15px] font-semibold text-[#1a1f36]">Environment Verification</h2>
                        <p className="text-[12px] text-[#697386]">
                          Safe runtime check for client-side Firebase environment keys
                        </p>
                    </div>
                  </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-[12px] font-mono">
                          <div className="p-3.5 rounded-md bg-[#f7f9fc] border border-[#e3e8ee] space-y-1">
                            <div className="text-[#697386] flex items-center gap-1.5 font-sans">
                              <Key className="w-3.5 h-3.5" />
                              API Key Config
                            </div>
                              <div className="font-medium text-[#1a1f36]">
                                {config.apiKey ? 'PRESENT (Masked)' : 'NOT FOUND'}
                              </div>
                            </div>

                                <div className="p-3.5 rounded-md bg-[#f7f9fc] border border-[#e3e8ee] space-y-1">
                                  <div className="text-[#697386] flex items-center gap-1.5 font-sans">
                                    <Terminal className="w-3.5 h-3.5" />
                                    Auth Domain
                                  </div>
                                    <div className="font-medium text-[#1a1f36]">
                                      {config.authDomain ? 'PRESENT' : 'NOT FOUND'}
                                    </div>
                                  </div>

                                      <div className="p-3.5 rounded-md bg-[#f7f9fc] border border-[#e3e8ee] space-y-1">
                                        <div className="text-[#697386] flex items-center gap-1.5 font-sans">
                                          <ShieldCheck className="w-3.5 h-3.5" />
                                          Project ID
                                        </div>
                                          <div className="font-medium text-[#1a1f36]">
                                            {config.projectId ? 'PRESENT' : 'NOT FOUND'}
                                          </div>
                                        </div>

                                            <div className="p-3.5 rounded-md bg-[#f7f9fc] border border-[#e3e8ee] space-y-1">
                                              <div className="text-[#697386] flex items-center gap-1.5 font-sans">
                                                <Server className="w-3.5 h-3.5" />
                                                Storage Bucket
                                              </div>
                                                <div className="font-medium text-[#1a1f36]">
                                                  {config.storageBucket ? 'PRESENT' : 'NOT FOUND'}
                                                </div>
                                              </div>

                                                  <div className="p-3.5 rounded-md bg-[#f7f9fc] border border-[#e3e8ee] space-y-1">
                                                    <div className="text-[#697386] flex items-center gap-1.5 font-sans">
                                                      <Activity className="w-3.5 h-3.5" />
                                                      Emulator Mode
                                                    </div>
                                                      <div className="font-medium text-amber-700">
                                                        {status.emulatorActive ? 'ENABLED' : 'DISABLED'}
                                                      </div>
                                                    </div>

                                                        <div className="p-3.5 rounded-md bg-[#f7f9fc] border border-[#e3e8ee] space-y-1">
                                                          <div className="text-[#697386] flex items-center gap-1.5 font-sans">
                                                            <Terminal className="w-3.5 h-3.5" />
                                                            Environment
                                                          </div>
                                                            <div className="font-medium text-[#1a1f36] uppercase">
                                                              {status.environmentName}
                                                            </div>
                                                          </div>
                                                        </div>
                                                      </div>
                                                    </div>
                                                    );
}
