'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import {
  Users,
  Plus,
  Upload,
  Camera,
  CheckCircle,
  XCircle,
  Search,
  Cpu,
  UserCheck,
  Edit2,
  Phone,
  Save,
  X,
  Smartphone,
  Eye,
} from 'lucide-react';
import { WorkersService } from '@/services/workers.service';
import { OrgContextService } from '@/services/org-context.service';
import { WorkerPhotosService } from '@/services/workerPhotos.service';
import { AttendanceService } from '@/services/attendance.service';
import { PaymentLedgerService, WorkerKhataSummary } from '@/services/payment-ledger.service';
import { getWorkerDisplayName, getTodayDateString, normalizeWorkerCode, compareWorkerCodes } from '@/lib/formatters';
import type { Worker, WorkerPhoto } from '@/types/worker';
import type { AttendanceRecord } from '@/types/attendance';
import { compressImageFile } from '@/lib/image-compress';

export default function WorkersPage() {
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [todayRecords, setTodayRecords] = useState<AttendanceRecord[]>([]);
  const [khataSummaries, setKhataSummaries] = useState<WorkerKhataSummary[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [workerFilterTab, setWorkerFilterTab] = useState<'all' | 'present_today' | 'enrolled'>('all');

  // Add Worker Form State
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [name, setName] = useState<string>('');
  const [workerCode, setWorkerCode] = useState<string>('');
  const [phone, setPhone] = useState<string>('');
  const [role, setRole] = useState<string>('');
  const [dailyRate, setDailyRate] = useState<string>('0');
  const [selectedPhotoFile, setSelectedPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);

  // Edit Worker Form State
  const [editingWorker, setEditingWorker] = useState<Worker | null>(null);
  const [editName, setEditName] = useState<string>('');
  const [editPhone, setEditPhone] = useState<string>('');
  const [editWorkerCode, setEditWorkerCode] = useState<string>('');
  const [editRole, setEditRole] = useState<string>('');
  const [editDailyRate, setEditDailyRate] = useState<string>('0');
  const [editSubmitting, setEditSubmitting] = useState<boolean>(false);
  const [editError, setEditError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  // Photo Uploader State
  const [selectedWorkerForPhoto, setSelectedWorkerForPhoto] = useState<Worker | null>(null);
  const [workerPhotos, setWorkerPhotos] = useState<WorkerPhoto[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState<boolean>(false);
  const [embeddingNotice, setEmbeddingNotice] = useState<string | null>(null);

  const today = getTodayDateString();

  const loadWorkers = useCallback(async () => {
    setLoading(true);
    try {
      const [workersData, todayAtt, khataData] = await Promise.all([
        WorkersService.getWorkers(),
        AttendanceService.getAttendanceRecords({ date: today }).catch(() => []),
        PaymentLedgerService.getAllWorkersKhataSummary().catch(() => ({ summaries: [] })),
      ]);
      setWorkers(workersData);
      setTodayRecords(todayAtt);
      setKhataSummaries(khataData.summaries || []);
    } catch (err) {
      console.error('Failed to load workers:', err);
    } finally {
      setLoading(false);
    }
  }, [today]);

  useEffect(() => {
    loadWorkers();
  }, [loadWorkers]);

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setSelectedPhotoFile(file);
      setPhotoPreviewUrl(URL.createObjectURL(file));
    }
  };

  const handleCreateWorker = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMsg('Worker name is required.');
      return;
    }

    let nextCode = workerCode.trim()
      ? normalizeWorkerCode(workerCode.trim())
      : WorkersService.generateNextWorkerCode(workers);

    if (WorkersService.isWorkerCodeTaken(nextCode, workers)) {
      nextCode = WorkersService.generateNextWorkerCode(workers);
    }

    setSubmitting(true);
    setErrorMsg(null);

    try {
      const formData = new FormData();
      formData.append('name', name);
      formData.append('workerCode', nextCode);
      formData.append('phone', phone);
      formData.append('role', role || 'General Worker');
      formData.append('dailyRate', dailyRate || '0');
      formData.append('orgId', OrgContextService.getOrgId());

      if (selectedPhotoFile) {
        // Automatically compress camera image before sending to avoid Vercel 413 Payload limit
        const compressedFile = await compressImageFile(selectedPhotoFile, 1280, 0.85);
        formData.append('file', compressedFile);
      }

      const res = await fetch('/api/workers/enroll', {
        method: 'POST',
        body: formData,
      });

      let data: any = {};
      try {
        data = await res.json();
      } catch {
        throw new Error(
          res.status === 413
            ? 'Image file is too large for upload. Please choose a smaller photo.'
            : `Server returned HTTP ${res.status}`
        );
      }

      if (res.ok && data.success) {
        setSuccessNotice(`Worker ${name} (${nextCode}) enrolled successfully!`);
        setName('');
        setWorkerCode('');
        setPhone('');
        setRole('');
        setDailyRate('0');
        setSelectedPhotoFile(null);
        setPhotoPreviewUrl(null);
        setShowAddModal(false);
        await loadWorkers();
      } else {
        setErrorMsg(data.error || 'Failed to enroll worker');
      }
    } catch (err: any) {
      console.error('Error creating worker:', err);
      setErrorMsg(err?.message || 'Failed to create worker.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenEditModal = (worker: Worker) => {
    setEditingWorker(worker);
    setEditName(worker.name);
    setEditPhone(worker.phone || '');
    setEditWorkerCode(worker.workerCode || '');
    setEditRole(worker.role || 'General Worker');
    setEditDailyRate(typeof worker.dailyRate === 'number' ? worker.dailyRate.toString() : '0');
    setEditError(null);
  };

  const handleSaveEditWorker = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingWorker) return;
    if (!editName.trim()) {
      setEditError('Worker name is required.');
      return;
    }

    const rateNum = parseFloat(editDailyRate);
    if (isNaN(rateNum) || rateNum < 0) {
      setEditError('Please enter a valid daily rate of 0 or greater.');
      return;
    }

    const trimmedCode = editWorkerCode.trim();
    if (trimmedCode) {
      const normCode = normalizeWorkerCode(trimmedCode);
      if (WorkersService.isWorkerCodeTaken(normCode, workers, editingWorker.id)) {
        setEditError(`Worker Code "${normCode}" is already assigned to another worker. Please choose a unique Worker Code.`);
        return;
      }
    }

    setEditSubmitting(true);
    setEditError(null);

    try {
      await WorkersService.updateWorker(editingWorker.id, {
        name: editName.trim(),
        phone: editPhone.trim(),
        workerCode: trimmedCode ? normalizeWorkerCode(trimmedCode) : '',
        role: editRole.trim(),
        dailyRate: rateNum,
      });

      setSuccessNotice(`Worker ${editName.trim()} updated successfully in Firestore!`);
      setEditingWorker(null);
      await loadWorkers();
    } catch (err: any) {
      console.error('Error updating worker:', err);
      setEditError(err?.message || 'Failed to update worker in Firestore.');
    } finally {
      setEditSubmitting(false);
    }
  };

  const handleToggleActive = async (workerId: string, currentActive: boolean) => {
    try {
      await WorkersService.toggleWorkerActive(workerId, !currentActive);
      await loadWorkers();
    } catch (err) {
      console.error('Error updating worker status:', err);
    }
  };

  const handleOpenPhotoModal = async (worker: Worker) => {
    setSelectedWorkerForPhoto(worker);
    setEmbeddingNotice(null);
    try {
      const photos = await WorkerPhotosService.getWorkerPhotos(worker.id);
      setWorkerPhotos(photos);
    } catch (err) {
      console.error('Error fetching worker photos:', err);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedWorkerForPhoto) return;

    setUploadingPhoto(true);
    setEmbeddingNotice(null);
    try {
      const compressed = await compressImageFile(file, 1280, 0.85);
      const uploaded = await WorkerPhotosService.uploadWorkerPhoto(selectedWorkerForPhoto.id, compressed);
      setWorkerPhotos((prev) => [uploaded, ...prev]);

      setEmbeddingNotice('Worker photo uploaded successfully!');
    } catch (err) {
      console.error('Failed to upload photo:', err);
      alert('Photo upload failed. Check file permissions.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const totalRegistered = workers.length;
  const presentTodayWorkerIds = useMemo(() => new Set(todayRecords.map((r) => r.workerId)), [todayRecords]);
  const presentTodayCount = presentTodayWorkerIds.size;
  const totalHajriAll = useMemo(() => khataSummaries.reduce((sum, s) => sum + s.totalHajriEarned, 0), [khataSummaries]);
  const totalAdvancesAll = useMemo(() => khataSummaries.reduce((sum, s) => sum + s.totalAdvancesPaid, 0), [khataSummaries]);

  const filteredWorkers = useMemo(() => {
    return workers.filter((w) => {
      const term = searchTerm.toLowerCase();
      const matchesSearch =
        w.name.toLowerCase().includes(term) ||
        (w.workerCode && w.workerCode.toLowerCase().includes(term)) ||
        (w.role && w.role.toLowerCase().includes(term)) ||
        (w.phone && w.phone.includes(term));

      if (!matchesSearch) return false;

      if (workerFilterTab === 'present_today') {
        return presentTodayWorkerIds.has(w.id);
      }
      if (workerFilterTab === 'enrolled') {
        return Boolean(w.photoUrl);
      }
      return true;
    }).sort(compareWorkerCodes);
  }, [workers, searchTerm, workerFilterTab, presentTodayWorkerIds]);

  return (
      <div className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-8 space-y-6">
        {/* Top Header */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-[#e3e8ee] pb-4">
            <div>
              <h1 className="text-2xl font-semibold text-[#1a1f36] tracking-tight">Workers Directory ({workers.length})</h1>
              <p className="text-[13px] text-[#4f566b] mt-0.5">Workforce profiles, daily rates, and AI face enrollment</p>
            </div>

            <button
              onClick={() => {
                const nextCode = WorkersService.generateNextWorkerCode(workers);
                setWorkerCode(nextCode);
                setShowAddModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white font-medium text-[13px] transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Enroll New Worker</span>
            </button>
          </div>

          {successNotice && (
              <div className="p-3.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-[13px] font-medium flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{successNotice}</span>
              </div>
      )}

                  {/* Workforce Top Summary Strip */}
                  <div className="border border-[#e3e8ee] rounded-lg bg-white grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#e3e8ee]">
                    <div className="p-4 space-y-1">
                      <div className="text-[#4f566b] text-[12.5px] font-medium">Total registered</div>
                      <div className="text-2xl font-semibold text-[#1a1f36] tabular-nums">{totalRegistered}</div>
                      <p className="text-[12px] text-[#697386]">Active &amp; enrolled staff</p>
                    </div>

                        <div className="p-4 space-y-1">
                          <div className="text-[#4f566b] text-[12.5px] font-medium">Present today</div>
                          <div className="text-2xl font-semibold text-[#1a1f36] tabular-nums">{presentTodayCount}</div>
                          <p className="text-[12px] text-emerald-700 font-medium tabular-nums">
                            {totalRegistered > 0 ? Math.round((presentTodayCount / totalRegistered) * 100) : 0}% turnout ({today})
                          </p>
                        </div>

                          <div className="p-4 space-y-1">
                            <div className="text-[#4f566b] text-[12.5px] font-medium">Total Hajri logged</div>
                            <div className="text-2xl font-semibold text-[#1a1f36] tabular-nums">{totalHajriAll.toFixed(1)}</div>
                            <p className="text-[12px] text-[#697386]">Workforce days</p>
                          </div>

                            <div className="p-4 space-y-1">
                              <div className="text-[#4f566b] text-[12.5px] font-medium">Advances disbursed</div>
                              <div className="text-2xl font-semibold text-[#1a1f36] tabular-nums">₹{totalAdvancesAll.toLocaleString('en-IN')}</div>
                              <p className="text-[12px] text-[#697386]">From WhatsApp receipts</p>
                            </div>
                          </div>

                          {/* Filter Tabs & Search Bar */}
                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 border-b border-[#e3e8ee] pb-3">
                              {/* Filter Tabs */}
                                <div className="flex items-center gap-6 overflow-x-auto text-[13px] font-medium">
                                  <button
                                    onClick={() => setWorkerFilterTab('all')}
            className={`pb-1.5 border-b-2 transition-colors whitespace-nowrap ${workerFilterTab === 'all' ? 'border-[#635bff] text-[#635bff]' : 'border-transparent text-[#4f566b] hover:text-[#1a1f36]'
                                      }`}
                                  >
                                    All Workers ({workers.length})
                                  </button>
                                  <button
                                    onClick={() => setWorkerFilterTab('present_today')}
            className={`pb-1.5 border-b-2 transition-colors whitespace-nowrap ${workerFilterTab === 'present_today' ? 'border-[#635bff] text-[#635bff]' : 'border-transparent text-[#4f566b] hover:text-[#1a1f36]'
                                      }`}
                                  >
                                    Present Today ({presentTodayCount})
                                  </button>
                                  <button
                                    onClick={() => setWorkerFilterTab('enrolled')}
            className={`pb-1.5 border-b-2 transition-colors whitespace-nowrap ${workerFilterTab === 'enrolled' ? 'border-[#635bff] text-[#635bff]' : 'border-transparent text-[#4f566b] hover:text-[#1a1f36]'
                                      }`}
                                  >
                                    AI Face Enrolled
                                  </button>
                                </div>

                                {/* Search Input */}
                                  <div className="relative max-w-xs w-full">
                                    <Search className="w-4 h-4 text-[#8792a2] absolute left-3 top-2.5" />
                                    <input
                                      type="text"
                                      placeholder="Search by worker name, code, phone..."
                                      value={searchTerm}
                                      onChange={(e) => setSearchTerm(e.target.value)}
                                      className="w-full pl-9 pr-3 py-1.5 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] placeholder-[#8792a2] text-[13px] focus:outline-none focus:border-[#635bff]"
                                    />
                                  </div>
                                </div>

                                {/* Worker List Cards */}
                                {loading ? (
        <div className="py-16 text-center text-[13px] text-[#697386]">Loading worker directory...</div>
                                ) : filteredWorkers.length === 0 ? (
                                      <div className="border border-[#e3e8ee] rounded-lg bg-white p-12 text-center space-y-2">
                                        <Users className="w-8 h-8 text-[#8792a2] mx-auto" />
                                        <p className="text-[14px] font-semibold text-[#1a1f36]">No workers found</p>
                                        <p className="text-[13px] text-[#697386]">
                                          Click &quot;Enroll New Worker&quot; to register a new construction worker with AI face photo.
                                        </p>
                                      </div>
                                      ) : (
                                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                        {filteredWorkers.map((worker) => {
                                          const todayRec = todayRecords.find((r) => r.workerId === worker.id);
                                          const khata = khataSummaries.find(
                                            (s) => s.workerId === worker.id || (worker.workerCode && s.workerCode === worker.workerCode)
                                          );

                                          return (
                                            <div
                                              key={worker.id}
                className={`border border-[#e3e8ee] rounded-lg bg-white p-5 flex flex-col justify-between gap-4 hover:border-[#cbd5e1] transition-colors ${!worker.active ? 'opacity-65 bg-[#f7f9fc]' : ''
                                                }`}
                                            >
                                              {/* Top Worker Identity Header */}
                                              <div className="flex items-start justify-between gap-3">
                                                  <div className="flex items-center gap-3 min-w-0">
                                                    {worker.photoUrl ? (
                                                        <div className="w-11 h-11 rounded-md overflow-hidden border border-[#e3e8ee] shrink-0 bg-[#f7f9fc]">
                                                          {/* eslint-disable-next-line @next/next/no-img-element */}
                                                          <img src={worker.photoUrl} alt={worker.name} className="w-full h-full object-cover" />
                                                        </div>
                                                        ) : (
                                                          <div className="w-11 h-11 rounded-md bg-[#f7f9fc] border border-[#e3e8ee] flex items-center justify-center text-[#3c4257] font-semibold text-[14px] shrink-0">
                                                            {worker.name.charAt(0)}
                                                          </div>
                    )}

                                                              <div className="min-w-0">
                                                                <h3 className="text-[14.5px] font-semibold text-[#1a1f36] truncate">
                                                                  {getWorkerDisplayName(worker)}
                                                                </h3>
                                                                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                                                    <span className="px-2 py-0.5 rounded bg-[#f7f9fc] text-[11px] font-medium text-[#4f566b] border border-[#e3e8ee]">
                                                                      {worker.role || 'General Worker'}
                                                                    </span>
                                                                      <span className="px-2 py-0.5 rounded bg-[#f7f9fc] text-[#1a1f36] text-[11px] font-medium border border-[#e3e8ee] tabular-nums">
                                                                        ₹{typeof worker.dailyRate === 'number' ? worker.dailyRate : 0}/day
                                                                      </span>
                                                                      {worker.phone ? (
                                                                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[11px] font-medium font-mono">
                                                                            <Phone className="w-2.5 h-2.5" />
                                                                            <span>{worker.phone}</span>
                                                                          </span>
                                                                          ) : (
                                                                          <button
                                                                            onClick={() => handleOpenEditModal(worker)}
                                                                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-800 text-[11px] font-medium hover:bg-amber-100 transition-colors"
                                                                          >
                                                                            <Smartphone className="w-2.5 h-2.5" />
                                                                            <span>Link Phone</span>
                                                                          </button>
                        )}
                                                                        </div>
                    </div>
                                                                </div>

                                                                  <div className="flex items-center gap-1 shrink-0">
                                                                    <button
                                                                      onClick={() => handleOpenEditModal(worker)}
                                                                      className="p-1.5 rounded-md border border-[#d8dee4] bg-white text-[#697386] hover:text-[#1a1f36] hover:bg-[#f7f9fc] transition-colors"
                                                                      title="Edit Worker Info"
                                                                    >
                                                                      <Edit2 className="w-3.5 h-3.5" />
                                                                    </button>
                    <button
                      onClick={() => handleToggleActive(worker.id, worker.active)}
                      className={`p-1.5 rounded-md border transition-colors ${worker.active
                        ? 'text-emerald-700 border-emerald-200 bg-emerald-50'
                        : 'text-[#697386] border-[#d8dee4] bg-[#f7f9fc]'
                        }`}
                      title={worker.active ? 'Active Worker' : 'Inactive Worker'}
                    >
                                                                    {worker.active ? <CheckCircle className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                                                                  </button>
                                                                </div>
                                                              </div>

                                                              {/* Today's Live Attendance Status Banner */}
                                                                <div className="px-3 py-1.5 rounded-md bg-[#f7f9fc] border border-[#e3e8ee] flex items-center justify-between text-[12px]">
                                                                  <span className="text-[#697386] font-medium">Today</span>
                                                                  {todayRec ? (
                                                                      <span className="inline-flex items-center gap-1 text-emerald-700 font-medium tabular-nums">
                                                                        <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                                                                        <span>Present ({typeof todayRec.hajri === 'number' ? todayRec.hajri : 0} Hajri)</span>
                                                                      </span>
                                                                      ) : (
                                                                        <span className="inline-flex items-center gap-1 text-rose-700 font-medium">
                                                                          <XCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                                                                          <span>Absent / Not checked-in</span>
                                                                        </span>
                  )}
                                                                      </div>

                                                                      {/* Khata Quick Snapshot */}
                                                                      {khata && (
                                                                            <div className="grid grid-cols-3 divide-x divide-[#e3e8ee] py-2 rounded-md border border-[#e3e8ee] bg-white text-center text-[12px]">
                                                                              <div className="px-2">
                                                                                <span className="text-[11px] text-[#697386] block">Total Hajri</span>
                                                                                <span className="font-semibold text-[#1a1f36] tabular-nums">{khata.totalHajriEarned}d</span>
                                                                              </div>
                                                                                <div className="px-2">
                                                                                  <span className="text-[11px] text-[#697386] block">Earned</span>
                                                                                  <span className="font-semibold text-[#1a1f36] tabular-nums">₹{khata.totalEarnedAmount.toLocaleString('en-IN')}</span>
                                                                                </div>
                                                                                    <div className="px-2">
                                                                                      <span className="text-[11px] text-[#697386] block">Net Due</span>
                                                                                      <span className={`font-semibold tabular-nums ${khata.netPayableBalance >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                                                                                        ₹{khata.netPayableBalance.toLocaleString('en-IN')}
                                                                                      </span>
                                                                                    </div>
                                                                                </div>
                )}

                                                                                  {/* Card Primary Action */}
                                                                                  <div className="space-y-2 pt-3 border-t border-[#e3e8ee] text-[12.5px] font-medium">
                                                                                    <Link
                                                                                      href={`/workers/${worker.id}`}
                                                                                      className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white transition-colors"
                                                                                    >
                                                                                      <Eye className="w-3.5 h-3.5" />
                                                                                      <span>View Details</span>
                                                                                    </Link>

                                                                                    <div className="flex items-center gap-2">
                                                                                      <button
                                                                                        onClick={() => handleOpenPhotoModal(worker)}
                                                                                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-md bg-white hover:bg-[#f7f9fc] text-[#3c4257] border border-[#d8dee4] transition-colors text-[12px]"
                                                                                      >
                                                                                        <Camera className="w-3.5 h-3.5 text-[#697386]" />
                                                                                        <span>Photos &amp; AI</span>
                                                                                      </button>

                                                                                      <button
                                                                                        onClick={() => handleOpenEditModal(worker)}
                                                                                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-md bg-white hover:bg-[#f7f9fc] text-[#3c4257] border border-[#d8dee4] transition-colors text-[12px]"
                                                                                      >
                                                                                        <Edit2 className="w-3.5 h-3.5 text-[#697386]" />
                                                                                        <span>Edit Info</span>
                                                                                      </button>
                                                                                    </div>
                                                                                  </div>
                                                                                </div>
                                                                                );
          })}
                                                                              </div>
      )}

                                                                              {/* Add / Enroll Worker Modal */}
                                                                              {showAddModal && (
                                                                                      <div className="fixed inset-0 z-50 bg-[#1a1f36]/40 backdrop-blur-[2px] flex items-center justify-center p-4">
                                                                                        <div className="max-w-md w-full bg-white rounded-lg p-6 space-y-4 shadow-[0_15px_35px_rgba(60,66,87,0.12),0_5px_15px_rgba(0,0,0,0.06)] border border-[#e3e8ee] max-h-[90vh] overflow-y-auto">
                                                                                          <div className="flex items-center justify-between border-b border-[#e3e8ee] pb-3">
                                                                                            <div>
                                                                                                <h2 className="text-base font-semibold text-[#1a1f36]">
                                                                                                  Enroll New Worker
                                                                                                </h2>
                                                                                                <p className="text-[12px] text-[#697386]">Upload profile photo and enter details for registration</p>
                                                                                            </div>
                                                                                            <button
                                                                                              onClick={() => setShowAddModal(false)}
                                                                                              className="text-[12.5px] font-medium text-[#697386] hover:text-[#1a1f36] px-2 py-1"
                                                                                            >
                                                                                              Cancel
                                                                                            </button>
                                                                                          </div>

                                                                                          {errorMsg && <p className="text-[12.5px] text-rose-700 font-medium p-2.5 rounded-md bg-rose-50 border border-rose-200">{errorMsg}</p>}

                                                                                            <form onSubmit={handleCreateWorker} className="space-y-3.5 text-[13px]">
                                                                                              <div>
                                                                                                  <label className="text-[12.5px] font-medium text-[#3c4257] block mb-1">
                                                                                                    Worker Full Name *
                                                                                                  </label>
                                                                                                  <input
                                                                                                    type="text"
                                                                                                    required
                                                                                                    placeholder="e.g. Amit Kumar"
                                                                                                    value={name}
                                                                                                    onChange={(e) => setName(e.target.value)}
                                                                                                    className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                                                                                                  />
                                                                                              </div>

                                                                                              <div className="grid grid-cols-2 gap-3">
                                                                                                <div>
                                                                                                    <label className="text-[12.5px] font-medium text-[#3c4257] block mb-1">
                                                                                                      Worker Code / ID *
                                                                                                    </label>
                                                                                                    <input
                                                                                                      type="text"
                                                                                                      required
                                                                                                      placeholder="e.g. WRK-006"
                                                                                                      value={workerCode}
                                                                                                      onChange={(e) => setWorkerCode(e.target.value)}
                                                                                                      className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                                                                                                    />
                                                                                                </div>

                                                                                                <div>
                                                                                                    <label className="text-[12.5px] font-medium text-[#3c4257] block mb-1">
                                                                                                      Role / Skill
                                                                                                    </label>
                                                                                                    <input
                                                                                                      type="text"
                                                                                                      placeholder="e.g. Mason, Welder"
                                                                                                      value={role}
                                                                                                      onChange={(e) => setRole(e.target.value)}
                                                                                                      className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                                                                                                    />
                                                                                                </div>
                                                                                              </div>

                                                                                              <div className="grid grid-cols-2 gap-3">
                                                                                                <div>
                                                                                                    <label className="text-[12.5px] font-medium text-[#3c4257] block mb-1">
                                                                                                      Phone Number (Optional)
                                                                                                    </label>
                                                                                                    <input
                                                                                                      type="text"
                                                                                                      placeholder="e.g. +91 9876543210"
                                                                                                      value={phone}
                                                                                                      onChange={(e) => setPhone(e.target.value)}
                                                                                                      className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                                                                                                    />
                                                                                                </div>

                                                                                                <div>
                                                                                                    <label className="text-[12.5px] font-medium text-[#3c4257] block mb-1 flex items-center justify-between">
                                                                                                      <span>Daily Wage (₹/day)</span>
                                                                                                      <span className="text-[11px] text-[#697386]">Hajri Rate</span>
                                                                                                    </label>
                                                                                                    <input
                                                                                                      type="number"
                                                                                                      step="any"
                                                                                                      placeholder="e.g. 0"
                                                                                                      value={dailyRate}
                                                                                                      onChange={(e) => setDailyRate(e.target.value)}
                                                                                                      className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff] tabular-nums"
                                                                                                    />
                                                                                                </div>
                                                                                              </div>

                                                                                              {/* Reference Profile Photo Uploader */}
                                                                                              <div className="pt-1">
                                                                                                  <label className="text-[12.5px] font-medium text-[#3c4257] block mb-1">
                                                                                                    Worker Profile Photo (For ID &amp; Directory Display)
                                                                                                  </label>

                                                                                                      <label className="block p-4 rounded-md border border-dashed border-[#cbd5e1] bg-[#f7f9fc] hover:bg-[#edf1f7] cursor-pointer text-center transition-colors">
                                                                                                        <Upload className="w-5 h-5 text-[#635bff] mx-auto mb-1.5" />
                                                                                                        <span className="text-[12.5px] font-medium text-[#1a1f36] block">
                                                                                                          {selectedPhotoFile ? selectedPhotoFile.name : 'Select Worker Profile Photo'}
                                                                                                        </span>
                                                                                                        <span className="text-[11px] text-[#697386] block mt-0.5">Clear front-facing photo for ID card</span>
                                                                                                        <input
                                                                                                          type="file"
                                                                                                          accept="image/*"
                                                                                                          onChange={handlePhotoSelect}
                                                                                                          className="hidden"
                                                                                                        />
                                                                                                      </label>

                                                                                                      {photoPreviewUrl && (
                  <div className="mt-2 relative rounded-md overflow-hidden border border-[#e3e8ee] bg-[#f7f9fc] h-32 flex items-center justify-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={photoPreviewUrl} alt="Preview" className="h-32 w-auto object-contain" />
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 pt-3 border-t border-[#e3e8ee]">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="flex-1 py-2 rounded-md bg-white border border-[#d8dee4] text-[#3c4257] font-medium text-[13px] hover:bg-[#f7f9fc]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-2 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white font-medium text-[13px] flex items-center justify-center gap-1.5 transition-colors"
                >
                  <UserCheck className="w-4 h-4" />
                  <span>{submitting ? 'Enrolling Worker...' : 'Enroll Worker'}</span>
                </button>
              </div>
            </form>
          </div>
                                                                                                  </div>
      )}

                                                                                                  {/* Worker Photos & ID Display Modal */}
                                                                                                  {selectedWorkerForPhoto && (
                                                                                                          <div className="fixed inset-0 z-50 bg-[#1a1f36]/40 backdrop-blur-[2px] flex items-center justify-center p-4">
                                                                                                            <div className="max-w-md w-full bg-white rounded-lg p-6 space-y-4 shadow-[0_15px_35px_rgba(60,66,87,0.12),0_5px_15px_rgba(0,0,0,0.06)] border border-[#e3e8ee] max-h-[90vh] overflow-y-auto">
                                                                                                              <div className="flex items-center justify-between border-b border-[#e3e8ee] pb-3">
                                                                                                                <div>
                                                                                                                    <h2 className="text-[15px] font-semibold text-[#1a1f36]">
                                                                                                                      Worker Photos &amp; ID Display
                                                                                                                    </h2>
                                                                                                                      <p className="text-[12px] font-medium text-[#635bff]">
                                                                                                                        {getWorkerDisplayName(selectedWorkerForPhoto)}
                                                                                                                      </p>
                                                                                                                    </div>
                                                                                                                    <button
                                                                                                                      onClick={() => setSelectedWorkerForPhoto(null)}
                                                                                                                      className="text-[12.5px] font-medium text-[#697386] hover:text-[#1a1f36] px-2 py-1"
                                                                                                                    >
                                                                                                                      Close
                                                                                                                    </button>
                                                                                                                </div>

                                                                                                                {embeddingNotice && (
                                                                                                                    <div className="p-3 rounded-md bg-[#f7f9fc] border border-[#e3e8ee] text-[#1a1f36] text-[12.5px] font-medium flex items-center gap-2">
                                                                                                                      <Cpu className="w-4 h-4 text-[#635bff] shrink-0" />
                                                                                                                      <span>{embeddingNotice}</span>
                                                                                                                    </div>
            )}

                                                                                                                    {/* Upload Button */}
                                                                                                                      <label className="w-full py-3 rounded-md border border-dashed border-[#cbd5e1] hover:border-[#635bff] bg-[#f7f9fc] flex items-center justify-center gap-2 text-[12.5px] font-medium text-[#3c4257] cursor-pointer transition-colors">
                                                                                                                        <Upload className="w-4 h-4 text-[#635bff]" />
                                                                                                                        <span>{uploadingPhoto ? 'Uploading & Generating SFace Embedding...' : 'Upload Additional Photo & Generate Embedding'}</span>
                                                                                                                        <input
                                                                                                                          type="file"
                                                                                                                          accept="image/*"
                                                                                                                          onChange={handleFileUpload}
                                                                                                                          disabled={uploadingPhoto}
                                                                                                                          className="hidden"
                                                                                                                        />
                                                                                                                      </label>

                                                                                                                      {/* Photos Grid */}
                                                                                                                      {workerPhotos.length === 0 ? (
                                                                                                                          <p className="text-[12.5px] text-[#697386] text-center py-4">
                                                                                                                            No reference photos uploaded yet. Multiple photos generate reference SFace vectors for high AI recognition precision.
                                                                                                                          </p>
                                                                                                                          ) : (
                                                                                                                          <div className="grid grid-cols-2 gap-3">
                                                                                                                            {workerPhotos.map((p) => (
                                                                                                                                <div key={p.id} className="relative rounded-md overflow-hidden border border-[#e3e8ee] aspect-square bg-[#f7f9fc]">
                                                                                                                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                                                                                                                  <img
                                                                                                                                    src={p.photoUrl}
                                                                                                                                    alt="Worker Reference"
                                                                                                                                    className="w-full h-full object-cover"
                                                                                                                                  />
                                                                                                                                </div>
                ))}
                                                                                                                              </div>
                                                                                                                            )}
                                                                                                                          </div>
                                                                                                                        </div>
                                                                                                                      )}

                                                                                                                      {/* Edit Worker Details Modal */}
                                                                                                                      {editingWorker && (
                                                                                                                              <div className="fixed inset-0 z-50 bg-[#1a1f36]/40 backdrop-blur-[2px] flex items-center justify-center p-4">
                                                                                                                                <div className="max-w-md w-full bg-white rounded-lg p-6 space-y-4 shadow-[0_15px_35px_rgba(60,66,87,0.12),0_5px_15px_rgba(0,0,0,0.06)] border border-[#e3e8ee]">
                                                                                                                                  <div className="flex items-center justify-between border-b border-[#e3e8ee] pb-3">
                                                                                                                                    <div>
                                                                                                                                        <h2 className="text-[15px] font-semibold text-[#1a1f36] flex items-center gap-2">
                                                                                                                                          <Edit2 className="w-4 h-4 text-[#635bff]" />
                                                                                                                                          <span>Edit Worker Details</span>
                                                                                                                                        </h2>
                                                                                                                                          <p className="text-[12px] text-[#697386]">
                                                                                                                                            Update worker profile and link WhatsApp mobile number in Firestore
                                                                                                                                          </p>
                                                                                                                                        </div>
                                                                                                                                        <button
                                                                                                                                          onClick={() => setEditingWorker(null)}
                                                                                                                                          className="text-[#697386] hover:text-[#1a1f36] p-1"
                                                                                                                                        >
                                                                                                                                          <X className="w-4 h-4" />
                                                                                                                                        </button>
                                                                                                                                    </div>

                                                                                                                                    {editError && (
                                                                                                                                        <p className="text-[12.5px] text-rose-700 font-medium p-2.5 rounded-md bg-rose-50 border border-rose-200">
                                                                                                                                          {editError}
                                                                                                                                        </p>
            )}

                                                                                                                                          <form onSubmit={handleSaveEditWorker} className="space-y-3.5 text-[13px]">
                                                                                                                                            <div>
                                                                                                                                                <label className="font-medium text-[12.5px] text-[#3c4257] block mb-1">
                                                                                                                                                  Worker Full Name *
                                                                                                                                                </label>
                                                                                                                                                <input
                                                                                                                                                  type="text"
                                                                                                                                                  required
                                                                                                                                                  placeholder="e.g. Ramesh Kumar"
                                                                                                                                                  value={editName}
                                                                                                                                                  onChange={(e) => setEditName(e.target.value)}
                                                                                                                                                  className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                                                                                                                                                />
                                                                                                                                            </div>

                                                                                                                                            <div>
                                                                                                                                                <label className="font-medium text-[12.5px] text-[#3c4257] block mb-1 flex items-center justify-between">
                                                                                                                                                  <span>WhatsApp Mobile Number</span>
                                                                                                                                                  <span className="text-[11px] text-emerald-700 font-medium">Enables 1-Tap QR &amp; GPay</span>
                                                                                                                                                </label>
                                                                                                                                                <input
                                                                                                                                                  type="text"
                                                                                                                                                  placeholder="e.g. +91 9876543210 or 9876543210"
                                                                                                                                                  value={editPhone}
                                                                                                                                                  onChange={(e) => setEditPhone(e.target.value)}
                                                                                                                                                  className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                                                                                                                                                />
                                                                                                                                                  <p className="text-[11px] text-[#697386] mt-1">
                                                                                                                                                    Jab worker QR code scan karke WhatsApp message bhejega, isi number se uska name automatically attendence mein record hoga.
                                                                                                                                                  </p>
                                                                                                                                                </div>

                                                                                                                                                <div className="grid grid-cols-2 gap-3">
                                                                                                                                                  <div>
                                                                                                                                                      <label className="font-medium text-[12.5px] text-[#3c4257] block mb-1">
                                                                                                                                                        Worker Code / ID
                                                                                                                                                      </label>
                                                                                                                                                      <input
                                                                                                                                                        type="text"
                                                                                                                                                        value={editWorkerCode}
                                                                                                                                                        onChange={(e) => setEditWorkerCode(e.target.value)}
                                                                                                                                                        placeholder="e.g. WRK-006"
                                                                                                                                                        className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                                                                                                                                                      />
                                                                                                                                                  </div>

                                                                                                                                                  <div>
                                                                                                                                                      <label className="font-medium text-[12.5px] text-[#3c4257] block mb-1">
                                                                                                                                                        Role / Trade
                                                                                                                                                      </label>
                                                                                                                                                      <input
                                                                                                                                                        type="text"
                                                                                                                                                        value={editRole}
                                                                                                                                                        onChange={(e) => setEditRole(e.target.value)}
                                                                                                                                                        placeholder="e.g. Mason, Welder"
                                                                                                                                                        className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                                                                                                                                                      />
                                                                                                                                                  </div>
                                                                                                                                                </div>

                                                                                                                                                <div>
                                                                                                                                                    <label className="font-medium text-[12.5px] text-[#3c4257] block mb-1 flex items-center justify-between">
                                                                                                                                                      <span>Daily Wage Rate (₹ / Day) *</span>
                                                                                                                                                      <span className="text-[11px] text-[#697386]">Hajri Base Rate</span>
                                                                                                                                                    </label>
                                                                                                                                                    <input
                                                                                                                                                      type="number"
                                                                                                                                                      step="any"
                                                                                                                                                      required
                                                                                                                                                      value={editDailyRate}
                                                                                                                                                      onChange={(e) => setEditDailyRate(e.target.value)}
                                                                                                                                                      placeholder="e.g. 500"
                                                                                                                                                      className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff] tabular-nums"
                                                                                                                                                    />
                                                                                                                                                </div>

                                                                                                                                                  <div className="flex items-center gap-2 pt-3 border-t border-[#e3e8ee]">
                                                                                                                                                    <button
                                                                                                                                                      type="button"
                                                                                                                                                      onClick={() => setEditingWorker(null)}
                                                                                                                                                      className="flex-1 py-2 rounded-md bg-white border border-[#d8dee4] text-[#3c4257] font-medium hover:bg-[#f7f9fc] transition-colors"
                                                                                                                                                    >
                                                                                                                                                      Cancel
                                                                                                                                                    </button>
                                                                                                                                                    <button
                                                                                                                                                      type="submit"
                                                                                                                                                      disabled={editSubmitting}
                                                                                                                                                      className="flex-1 py-2 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white font-medium flex items-center justify-center gap-1.5 transition-colors"
                                                                                                                                                    >
                                                                                                                                                      <Save className="w-4 h-4" />
                                                                                                                                                      <span>{editSubmitting ? 'Saving...' : 'Save Changes'}</span>
                                                                                                                                                    </button>
                                                                                                                                                  </div>
                                                                                                                                                </form>
                                                                                                                                            </div>
                                                                                                                                          </div>
      )}
                                                                                                                                        </div>
                                                                                                                                        );
}
