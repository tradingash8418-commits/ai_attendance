'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Users } from 'lucide-react';
import { WorkersService } from '@/services/workers.service';
import WorkerProfileDossierModal from '@/components/WorkerProfileDossierModal';
import type { Worker } from '@/types/worker';

export default function WorkerAttendancePage() {
  const params = useParams();
  const workerId = params?.workerId as string;

  const [worker, setWorker] = useState<Worker | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const loadWorker = useCallback(async (isSilent = false) => {
    if (!workerId) return;
    if (!isSilent) setLoading(true);
    try {
      const workerData = await WorkersService.getWorkerById(workerId);
      setWorker(workerData);
    } catch (err) {
      console.error('Failed to load worker profile:', err);
    } finally {
      if (!isSilent) setLoading(false);
    }
  }, [workerId]);

  useEffect(() => {
    loadWorker(false);
  }, [loadWorker]);

  return (
      <div className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-6 space-y-6">
        {/* Top Navigation */}
        <div className="flex items-center justify-between">
          <Link
            href="/workers"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white border border-[#d8dee4] text-[12.5px] font-medium text-[#3c4257] hover:text-[#1a1f36] hover:bg-[#f7f9fc] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Workers Directory</span>
          </Link>
        </div>

        {loading ? (
            <div className="py-24 text-center text-[13px] text-[#697386]">
              Loading worker attendance history...
            </div>
            ) : !worker ? (
                <div className="border border-[#e3e8ee] rounded-lg bg-white p-12 text-center space-y-3">
                  <Users className="w-8 h-8 text-[#8792a2] mx-auto" />
                  <p className="text-[15px] font-semibold text-[#1a1f36]">Worker record not found</p>
                  <p className="text-[13px] text-[#697386]">
                    The requested worker profile could not be found or has been deleted.
                  </p>
                  <Link
                    href="/workers"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white text-[13px] font-medium transition-colors"
                  >
                    <span>Go to Workers Directory</span>
                  </Link>
                </div>
                ) : (
                  <div className="bg-white rounded-lg border border-[#e3e8ee] overflow-hidden">
                    <WorkerProfileDossierModal
                      worker={worker}
                      isFullPage={true}
                      defaultTab="attendance"
                      onWorkerUpdated={() => loadWorker(true)}
                    />
                  </div>
      )}
                </div>
                );
}

