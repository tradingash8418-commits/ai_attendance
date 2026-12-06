'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Plus,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Search,
  RefreshCw,
  History,
  CheckCircle2,
  Pencil,
  AlertTriangle,
  XCircle,
  ExternalLink,
} from 'lucide-react';
import { AttendanceService } from '@/services/attendance.service';
import { AttendanceSessionsService } from '@/services/attendanceSessions.service';
import { SitesService } from '@/services/sites.service';
import { WorkersService } from '@/services/workers.service';
import WorkerProfileDossierModal from '@/components/WorkerProfileDossierModal';
import { getWorkerDisplayName, getTodayDateString, formatTime, convertTimeToIsoString, compareWorkerCodes } from '@/lib/formatters';
import type { AttendanceSession, AttendanceRecord } from '@/types/attendance';
import type { Site } from '@/types/site';
import type { Worker } from '@/types/worker';

export default function AttendancePage() {
  const todayStr = getTodayDateString();
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [viewMode, setViewMode] = useState<'selected_date' | 'absent_workers' | 'all_history'>('selected_date');

  const [sessions, setSessions] = useState<AttendanceSession[]>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Worker Profile Dossier Modal State
  const [selectedDossierWorker, setSelectedDossierWorker] = useState<Worker | null>(null);

  // Search & Filter State
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [siteFilter, setSiteFilter] = useState<string>('all');

  // Manual Attendance Record Modal
  const [showManualModal, setShowManualModal] = useState<boolean>(false);
  const [manualDate, setManualDate] = useState<string>(todayStr);
  const [selectedSiteId, setSelectedSiteId] = useState<string>('');
  const [selectedWorkerId, setSelectedWorkerId] = useState<string>('');
  const [submittingRecord, setSubmittingRecord] = useState<boolean>(false);

  // Contractor Edit / Overwrite Record Modal State
  const [editingRecord, setEditingRecord] = useState<AttendanceRecord | null>(null);
  const [editCheckIn, setEditCheckIn] = useState<string>('');
  const [editCheckOut, setEditCheckOut] = useState<string>('');
  const [editHajri, setEditHajri] = useState<number>(1.0);
  const [editHajriLabel, setEditHajriLabel] = useState<string>('Normal');
  const [editStatus, setEditStatus] = useState<'present' | 'unmatched' | 'absent'>('present');
  const [editWorkedHours, setEditWorkedHours] = useState<string>('Full Day');
  const [editReason, setEditReason] = useState<string>('');
  const [savingEdit, setSavingEdit] = useState<boolean>(false);

  const loadAttendanceData = useCallback(async () => {
    setLoading(true);
    try {
      const isAllHistory = viewMode === 'all_history';
      const dateParam = isAllHistory ? undefined : selectedDate;

      const [sessionsData, recordsData, sitesData, workersData] = await Promise.all([
        AttendanceSessionsService.getAttendanceSessions(dateParam || 'all'),
        AttendanceService.getAttendanceRecords(dateParam ? { date: dateParam } : undefined),
        SitesService.getSites(),
        WorkersService.getWorkers(),
      ]);

      setSessions(sessionsData);
      setRecords(recordsData);
      setSites(sitesData);
      setWorkers(workersData);
    } catch (err) {
      console.error('Failed to load attendance data:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedDate, viewMode]);

  useEffect(() => {
    loadAttendanceData();
  }, [loadAttendanceData]);

  // Absent Workers computation for the selected date
  const presentWorkerIds = useMemo(() => {
    const set = new Set<string>();
    records.forEach((r) => {
      if (r.workerId) set.add(r.workerId);
    });
    return set;
  }, [records]);

  const absentWorkersList = useMemo(() => {
    return workers.filter((w) => {
      if (w.active === false) return false;
      const isPresent = presentWorkerIds.has(w.id) || (w.workerCode && presentWorkerIds.has(w.workerCode));
      if (isPresent) return false;

      const q = searchTerm.toLowerCase().trim();
      if (!q) return true;

      const wName = (w.name || '').toLowerCase();
      const wCode = (w.workerCode || '').toLowerCase();
      const wPhone = (w.phone || '').toLowerCase();
      return wName.includes(q) || wCode.includes(q) || wPhone.includes(q);
    }).sort(compareWorkerCodes);
  }, [workers, presentWorkerIds, searchTerm]);

  // Date Navigation Helpers
  const handleShiftDate = (days: number) => {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() + days);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    setSelectedDate(`${yyyy}-${mm}-${dd}`);
  };

  const handleOpenEditModal = (r: AttendanceRecord) => {
    setEditingRecord(r);
    setEditCheckIn(formatTime(r.checkInTime, '10:00 AM'));
    setEditCheckOut(formatTime(r.checkOutTime, '-'));
    setEditHajri(typeof r.hajri === 'number' ? r.hajri : 1.0);
    setEditHajriLabel(r.hajriLabel || 'Normal');
    setEditStatus((r.status as any) || 'present');
    setEditWorkedHours(r.workedHours || '8h 00m');
    setEditReason((r as any).overwriteReason || '');
  };

  const handleSaveEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRecord) return;
    setSavingEdit(true);
    try {
      const recordDate = editingRecord.date || selectedDate || todayStr;
      const isoCheckIn = convertTimeToIsoString(editCheckIn, recordDate);
      const isoCheckOut = editCheckOut === '-' ? null : convertTimeToIsoString(editCheckOut, recordDate);

      await AttendanceService.updateAttendanceRecord(editingRecord.id, {
        checkInTime: isoCheckIn,
        checkOutTime: isoCheckOut,
        hajri: Number(editHajri),
        hajriLabel: editHajriLabel,
        status: editStatus,
        workedHours: editWorkedHours,
        isOverwrittenByContractor: true,
        overwriteReason: editReason,
      });

      setEditingRecord(null);
      await loadAttendanceData();
    } catch (err) {
      console.error('Error overwriting attendance record:', err);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleManualRecordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSiteId || !selectedWorkerId) return;
    setSubmittingRecord(true);

    try {
      let sessionId = sessions.find((s) => s.siteId === selectedSiteId)?.id;
      if (!sessionId) {
        const siteObj = sites.find((s) => s.id === selectedSiteId);
        sessionId = await AttendanceSessionsService.createAttendanceSession({
          siteId: selectedSiteId,
          supervisorId: siteObj?.supervisorId || 'manual_owner',
          date: manualDate,
          status: 'completed',
        });
      }

      await AttendanceService.recordWorkerAttendance({
        attendanceSessionId: sessionId,
        workerId: selectedWorkerId,
        siteId: selectedSiteId,
        date: manualDate,
        attendancePhotoUrl: '',
        submittedBy: 'Owner Dashboard Manual Review',
      });

      setShowManualModal(false);
      setSelectedWorkerId('');
      await loadAttendanceData();
    } catch (err) {
      console.error('Error creating manual attendance record:', err);
    } finally {
      setSubmittingRecord(false);
    }
  };

  const getHajriBadgeStyle = (hajri: number | null | undefined) => {
    if (hajri === 1.0) return 'bg-blue-50 text-blue-700 border-blue-200';
    if (hajri === 1.5) return 'bg-amber-50 text-amber-700 border-amber-200';
    if (hajri === 2.0) return 'bg-purple-50 text-purple-700 border-purple-200';
    if (hajri === 2.5) return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    if (hajri === 3.0) return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    return 'bg-slate-100 text-slate-600 border-slate-200';
  };

  const getStatusBadgeStyle = (status: string | undefined) => {
    if (status === 'present') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (status === 'unmatched') return 'bg-amber-50 text-amber-700 border-amber-200';
    if (status === 'absent') return 'bg-rose-50 text-rose-700 border-rose-200';
    return 'bg-slate-50 text-slate-600 border-slate-200';
  };

  // Filtered records based on search & site filter (Sorted by Worker ID)
  const filteredRecords = useMemo(() => {
    return records
      .filter((r) => {
        const worker = workers.find((w) => w.id === r.workerId || w.workerCode === r.workerId);
        const workerName = worker ? worker.name.toLowerCase() : '';
        const workerCode = worker?.workerCode ? worker.workerCode.toLowerCase() : '';
        const q = searchTerm.toLowerCase();

        const matchesSearch = !searchTerm || workerName.includes(q) || workerCode.includes(q) || r.workerId.toLowerCase().includes(q);
        const matchesSite = siteFilter === 'all' || r.siteId === siteFilter;
        return matchesSearch && matchesSite;
      })
      .sort((a, b) => {
        const workerA = workers.find((w) => w.id === a.workerId || w.workerCode === a.workerId);
        const workerB = workers.find((w) => w.id === b.workerId || w.workerCode === b.workerId);
        return compareWorkerCodes(workerA || { name: a.workerId }, workerB || { name: b.workerId });
      });
  }, [records, workers, searchTerm, siteFilter]);

  const totalHajriInView = filteredRecords.reduce((sum, r) => {
    const h = typeof r.hajri === 'number' ? r.hajri : 0;
    return sum + h;
  }, 0);

  const uniqueWorkersCount = new Set(filteredRecords.map((r) => r.workerId)).size;
  const absentCount = Math.max(0, workers.filter((w) => w.active !== false).length - uniqueWorkersCount);

  return (
    <div className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-8 space-y-6">
      {/* 1. Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-[#e3e8ee] pb-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#1a1f36] tracking-tight">Daily Attendance &amp; Hajri Logs</h1>
          <p className="text-[13px] text-[#4f566b] mt-0.5">
            Real-time multi-site workforce check-ins, time-slab Hajri calculation, and manual contractor overwrite edits.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={loadAttendanceData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white border border-[#d8dee4] text-[12.5px] font-medium text-[#3c4257] hover:bg-[#f7f9fc] transition-colors"
            title="Refresh Attendance Logs"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#697386] ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            onClick={() => {
              setManualDate(selectedDate || todayStr);
              setShowManualModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white font-medium text-[13px] transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Manual Entry</span>
          </button>
        </div>
      </div>

      {/* 2. Interactive Date Navigation Bar & History Toggle */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#e3e8ee] pb-4">
        {/* Left: View Mode Selector */}
        <div className="flex flex-wrap items-center gap-6">
          <button
            onClick={() => setViewMode('selected_date')}
            className={`pb-1.5 text-[13px] font-medium border-b-2 transition-colors flex items-center gap-2 ${
              viewMode === 'selected_date'
                ? 'border-[#635bff] text-[#635bff]'
                : 'border-transparent text-[#4f566b] hover:text-[#1a1f36]'
            }`}
          >
            <Calendar className="w-4 h-4" />
            <span>Single Day Log</span>
          </button>

          <button
            onClick={() => setViewMode('absent_workers')}
            className={`pb-1.5 text-[13px] font-medium border-b-2 transition-colors flex items-center gap-2 ${
              viewMode === 'absent_workers'
                ? 'border-rose-600 text-rose-700'
                : 'border-transparent text-[#4f566b] hover:text-[#1a1f36]'
            }`}
          >
            <XCircle className={`w-4 h-4 ${viewMode === 'absent_workers' ? 'text-rose-600' : 'text-[#697386]'}`} />
            <span>Absent Workers ({absentWorkersList.length})</span>
          </button>

          <button
            onClick={() => setViewMode('all_history')}
            className={`pb-1.5 text-[13px] font-medium border-b-2 transition-colors flex items-center gap-2 ${
              viewMode === 'all_history'
                ? 'border-[#635bff] text-[#635bff]'
                : 'border-transparent text-[#4f566b] hover:text-[#1a1f36]'
            }`}
          >
            <History className="w-4 h-4" />
            <span>All Historical Logs</span>
          </button>
        </div>

        {/* Right: Date Picker Controls */}
        {viewMode !== 'all_history' ? (
          <div className="flex items-center gap-2 w-full lg:w-auto justify-start lg:justify-end">
            <button
              onClick={() => handleShiftDate(-1)}
              className="p-1.5 rounded-md bg-white border border-[#d8dee4] text-[#4f566b] hover:bg-[#f7f9fc] hover:text-[#1a1f36] transition-colors"
              title="Previous Day"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-3 py-1.5 rounded-md bg-white border border-[#d8dee4] text-[13px] font-medium text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
            />

            <button
              onClick={() => handleShiftDate(1)}
              className="p-1.5 rounded-md bg-white border border-[#d8dee4] text-[#4f566b] hover:bg-[#f7f9fc] hover:text-[#1a1f36] transition-colors"
              title="Next Day"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            {selectedDate !== todayStr && (
              <button
                onClick={() => setSelectedDate(todayStr)}
                className="px-3 py-1.5 rounded-md bg-[#f7f9fc] hover:bg-[#edf1f7] text-[#635bff] font-medium text-[12.5px] border border-[#e3e8ee] transition-colors"
              >
                Today
              </button>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-2 text-[12.5px] font-medium text-[#4f566b]">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>Viewing all past &amp; present attendance logs</span>
          </div>
        )}
      </div>

      {/* 3. Summary Metric Strip */}
      <div className="border border-[#e3e8ee] rounded-lg bg-white grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#e3e8ee]">
        <div className="p-4 space-y-1">
          <div className="text-[12.5px] font-medium text-[#4f566b]">Total Hajri units</div>
          <div className="text-2xl font-semibold text-[#1a1f36] tracking-tight tabular-nums">
            {totalHajriInView.toFixed(1)} <span className="text-[13px] font-normal text-[#697386]">Hajri</span>
          </div>
          <p className="text-[12px] text-[#697386]">
            {viewMode === 'all_history' ? 'Across all recorded dates' : `Calculated for ${selectedDate}`}
          </p>
        </div>

        <div className="p-4 space-y-1">
          <div className="text-[12.5px] font-medium text-[#4f566b]">Workers present</div>
          <div className="text-2xl font-semibold text-[#1a1f36] tracking-tight tabular-nums">
            {uniqueWorkersCount} <span className="text-[13px] font-normal text-[#697386]">present</span>
          </div>
          <p className="text-[12px] text-[#697386]">
            Total active workforce: {workers.length}
          </p>
        </div>

        <div className="p-4 space-y-1">
          <div className="text-[12.5px] font-medium text-[#4f566b]">Absent workers</div>
          <div className="text-2xl font-semibold text-rose-700 tracking-tight tabular-nums">
            {absentCount} <span className="text-[13px] font-normal text-[#697386]">absent</span>
          </div>
          <p className="text-[12px] text-[#697386]">
            Not checked in on {selectedDate}
          </p>
        </div>

        <div className="p-4 space-y-1">
          <div className="text-[12.5px] font-medium text-[#4f566b]">Check-in records</div>
          <div className="text-2xl font-semibold text-[#1a1f36] tracking-tight tabular-nums">
            {filteredRecords.length} <span className="text-[13px] font-normal text-[#697386]">entries</span>
          </div>
          <p className="text-[12px] text-[#697386]">
            {sessions.length} WhatsApp sessions processed
          </p>
        </div>
      </div>

      {/* 4. Filter & Search Controls */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-[#8792a2] absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={viewMode === 'absent_workers' ? 'Search absent worker by name or code...' : 'Search by worker name or code...'}
            className="w-full pl-9 pr-3 py-1.5 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] placeholder:text-[#8792a2] focus:outline-none focus:border-[#635bff]"
          />
        </div>

        {viewMode !== 'absent_workers' && (
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <span className="text-[12.5px] font-medium text-[#4f566b]">Site:</span>
            <select
              value={siteFilter}
              onChange={(e) => setSiteFilter(e.target.value)}
              className="px-3 py-1.5 rounded-md bg-white border border-[#d8dee4] text-[13px] font-medium text-[#3c4257] focus:outline-none focus:border-[#635bff]"
            >
              <option value="all">All Sites</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* 5. Attendance Records / Absent Workers Table */}
      {viewMode === 'absent_workers' ? (
        <div className="space-y-3">
          <div className="p-3 bg-rose-50/70 rounded-md border border-rose-200 flex flex-col sm:flex-row items-center justify-between gap-2 text-[12.5px] text-rose-900 font-medium">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>
                Showing <strong>{absentWorkersList.length} Absent Workers</strong> for{' '}
                <span className="font-mono">{selectedDate}</span> who have not checked in yet.
              </span>
            </div>
            <span className="text-[12px] text-rose-700 font-medium tabular-nums">
              Total Active Staff: {workers.length}
            </span>
          </div>

          {loading ? (
            <div className="py-12 text-center text-[13px] text-[#697386]">Loading absent workers list...</div>
          ) : absentWorkersList.length === 0 ? (
            <div className="border border-[#e3e8ee] rounded-lg bg-white p-12 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
              <p className="text-[14px] font-semibold text-[#1a1f36]">100% Workforce Attendance Recorded</p>
              <p className="text-[13px] text-[#697386] max-w-md mx-auto">
                All active workers have checked in for {selectedDate}.
              </p>
            </div>
          ) : (
            <div className="border border-[#e3e8ee] rounded-lg bg-white overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px] border-collapse">
                  <thead>
                    <tr className="bg-[#f7f9fc] border-b border-[#e3e8ee] text-[#4f566b] font-medium text-[12px]">
                      <th className="py-2.5 px-4 font-medium">Worker Name &amp; Code</th>
                      <th className="py-2.5 px-4 font-medium">Phone Number</th>
                      <th className="py-2.5 px-4 font-medium">Role &amp; Wage Rate</th>
                      <th className="py-2.5 px-4 font-medium">Attendance Status</th>
                      <th className="py-2.5 px-4 text-center font-medium">Quick Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e3e8ee]">
                    {absentWorkersList.map((worker) => (
                      <tr
                        key={worker.id}
                        className="hover:bg-[#fafbfc] transition-colors cursor-pointer group"
                        onClick={() => setSelectedDossierWorker(worker)}
                        title="Click to view worker profile dossier & khata"
                      >
                        <td className="py-3 px-4">
                          <div className="font-medium text-[#1a1f36] group-hover:text-[#635bff] transition-colors flex items-center gap-1.5">
                            <span>{getWorkerDisplayName(worker)}</span>
                            <ExternalLink className="w-3 h-3 text-[#8792a2] opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-[12.5px] text-[#4f566b]">
                          {worker.phone || 'No phone linked'}
                        </td>
                        <td className="py-3 px-4 text-[#3c4257]">
                          <span className="px-2 py-0.5 rounded bg-[#f7f9fc] text-[#4f566b] font-medium mr-2 border border-[#e3e8ee] text-[12px]">
                            {worker.role || 'General Worker'}
                          </span>
                          <span className="font-medium text-[#1a1f36] tabular-nums">₹{typeof worker.dailyRate === 'number' ? worker.dailyRate : 0}/day</span>
                        </td>
                        <td className="py-3 px-4">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-50 text-rose-700 font-medium text-[11.5px]">
                            <XCircle className="w-3 h-3 text-rose-600 shrink-0" />
                            <span>Absent</span>
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                          <button
                            onClick={() => {
                              setSelectedWorkerId(worker.id);
                              setManualDate(selectedDate || todayStr);
                              setShowManualModal(true);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white font-medium text-[12px] transition-colors"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Mark Present</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {loading ? (
            <div className="py-12 text-center text-[13px] text-[#697386]">Loading attendance records...</div>
          ) : filteredRecords.length === 0 ? (
            <div className="border border-[#e3e8ee] rounded-lg bg-white p-12 text-center space-y-2">
              <Calendar className="w-8 h-8 text-[#8792a2] mx-auto" />
              <p className="text-[14px] font-semibold text-[#1a1f36]">
                No attendance records found for {viewMode === 'all_history' ? 'the selected filter' : selectedDate}
              </p>
              <p className="text-[13px] text-[#697386] max-w-md mx-auto">
                Use the date picker at the top to switch to another date, click &quot;All Historical Logs&quot;, or click &quot;Manual Entry&quot; to log attendance.
              </p>
            </div>
          ) : (
            <div className="border border-[#e3e8ee] rounded-lg bg-white overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px] border-collapse">
                  <thead>
                    <tr className="bg-[#f7f9fc] border-b border-[#e3e8ee] text-[#4f566b] font-medium text-[12px]">
                      {viewMode === 'all_history' && <th className="py-2.5 px-4 font-medium">Date</th>}
                      <th className="py-2.5 px-4 font-medium">Worker</th>
                      <th className="py-2.5 px-4 font-medium">Site</th>
                      <th className="py-2.5 px-4 font-medium">Check-In</th>
                      <th className="py-2.5 px-4 font-medium">Check-Out</th>
                      <th className="py-2.5 px-4 font-medium">Duration</th>
                      <th className="py-2.5 px-4 font-medium">Hajri Value</th>
                      <th className="py-2.5 px-4 font-medium">Status</th>
                      <th className="py-2.5 px-4 text-center font-medium">Edit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e3e8ee]">
                    {filteredRecords.map((r) => {
                      const worker = workers.find(
                        (w) => w.id === r.workerId || w.workerCode === r.workerId
                      );
                      const checkInSite = sites.find((s) => s.id === r.siteId);
                      const checkOutSite = sites.find((s) => s.id === (r.checkOutSiteId || r.siteId));
                      const isOverwritten = Boolean((r as any).isOverwrittenByContractor);
                      const isCrossSite = Boolean(r.checkOutSiteId && r.checkOutSiteId !== r.siteId);

                      return (
                        <tr
                          key={r.id}
                          className="hover:bg-[#fafbfc] transition-colors cursor-pointer group"
                          onClick={() => {
                            if (worker) setSelectedDossierWorker(worker);
                          }}
                          title="Click to view worker profile dossier & khata"
                        >
                          {viewMode === 'all_history' && (
                            <td className="py-3 px-4 font-mono text-[12.5px] font-medium text-[#3c4257]">
                              {r.date}
                            </td>
                          )}
                          <td className="py-3 px-4">
                            <div className="font-medium text-[#1a1f36] group-hover:text-[#635bff] transition-colors flex items-center gap-1.5">
                              <span>
                                {worker ? getWorkerDisplayName(worker) : r.workerId}
                              </span>
                              <ExternalLink className="w-3 h-3 text-[#8792a2] opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                              {isOverwritten && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-50 text-[10.5px] font-medium text-amber-800">
                                  Overwritten
                                </span>
                              )}
                            </div>
                            {worker?.phone && (
                              <span className="text-[11.5px] text-[#697386] font-mono">{worker.phone}</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-[#4f566b]">
                            {isCrossSite ? (
                              <div className="flex flex-col text-[12px] leading-tight space-y-0.5">
                                <span className="text-[#1a1f36] font-medium flex items-center gap-1">
                                  <span className="text-[10px] px-1 rounded bg-[#f7f9fc] border border-[#e3e8ee] text-[#4f566b]">IN</span>
                                  <span>{checkInSite?.name || 'Unknown'}</span>
                                </span>
                                <span className="text-[#4f566b] flex items-center gap-1">
                                  <span className="text-[10px] px-1 rounded bg-[#f7f9fc] border border-[#e3e8ee] text-[#4f566b]">OUT</span>
                                  <span>{checkOutSite?.name || 'Unknown'}</span>
                                </span>
                              </div>
                            ) : (
                              <span>{checkInSite ? checkInSite.name : 'Unknown Site'}</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-[#3c4257] tabular-nums">
                            <div className="font-medium">{formatTime(r.checkInTime, '10:00 AM')}</div>
                            {checkInSite && (
                              <span className="block text-[11px] text-[#697386] mt-0.5">{checkInSite.name}</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-[#3c4257] tabular-nums">
                            <div className="font-medium">{formatTime(r.checkOutTime, '-')}</div>
                            {r.checkOutTime && checkOutSite && (
                              <span className="block text-[11px] text-[#697386] mt-0.5">{checkOutSite.name}</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-[#697386] tabular-nums">
                            {r.workedHours || 'In Progress'}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`px-2 py-0.5 rounded font-medium text-[11.5px] border ${getHajriBadgeStyle(
                                r.hajri
                              )}`}
                            >
                              {r.hajri !== undefined && r.hajri !== null
                                ? `${r.hajri} (${r.hajriLabel || (r.hajri === 0 ? 'In Progress' : 'Normal')})`
                                : '0.0 (In Progress)'}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <span className={`px-2 py-0.5 rounded font-medium text-[11px] capitalize border ${getStatusBadgeStyle(r.status)}`}>
                              {r.status || 'present'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                            <button
                              onClick={() => handleOpenEditModal(r)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white hover:bg-[#f7f9fc] text-[#3c4257] font-medium text-[12px] border border-[#d8dee4] transition-colors"
                              title="Edit / Overwrite Check-In, Check-Out, Hajri or Status"
                            >
                              <Pencil className="w-3 h-3 text-[#697386]" />
                              <span>Edit</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Manual Entry Modal */}
      {showManualModal && (
        <div className="fixed inset-0 z-50 bg-[#1a1f36]/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white rounded-lg p-6 space-y-4 shadow-[0_15px_35px_rgba(60,66,87,0.12),0_5px_15px_rgba(0,0,0,0.06)] border border-[#e3e8ee]">
            <h2 className="text-base font-semibold text-[#1a1f36] border-b border-[#e3e8ee] pb-3">Manual Attendance Record</h2>

            <form onSubmit={handleManualRecordSubmit} className="space-y-4 text-[13px]">
              <div>
                <label className="font-medium text-[12.5px] text-[#3c4257] block mb-1">
                  Attendance Date *
                </label>
                <input
                  type="date"
                  required
                  value={manualDate}
                  onChange={(e) => setManualDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                />
              </div>

              <div>
                <label className="font-medium text-[12.5px] text-[#3c4257] block mb-1">
                  Select Construction Site *
                </label>
                <select
                  required
                  value={selectedSiteId}
                  onChange={(e) => setSelectedSiteId(e.target.value)}
                  className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                >
                  <option value="">-- Choose Site --</option>
                  {sites
                    .filter((s) => s.active)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="font-medium text-[12.5px] text-[#3c4257] block mb-1">
                  Select Worker *
                </label>
                <select
                  required
                  value={selectedWorkerId}
                  onChange={(e) => setSelectedWorkerId(e.target.value)}
                  className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                >
                  <option value="">-- Choose Worker --</option>
                  {workers
                    .filter((w) => w.active)
                    .map((w) => (
                      <option key={w.id} value={w.id}>
                        {getWorkerDisplayName(w)}
                      </option>
                    ))}
                </select>
              </div>

              <div className="flex items-center gap-2 pt-3 border-t border-[#e3e8ee]">
                <button
                  type="button"
                  onClick={() => setShowManualModal(false)}
                  className="flex-1 py-2 rounded-md bg-white border border-[#d8dee4] text-[#3c4257] font-medium hover:bg-[#f7f9fc] transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingRecord}
                  className="flex-1 py-2 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white font-medium transition-colors"
                >
                  {submittingRecord ? 'Saving...' : 'Save Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Contractor Overwrite / Edit Modal */}
      {editingRecord && (
        <div className="fixed inset-0 z-50 bg-[#1a1f36]/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="max-w-lg w-full bg-white rounded-lg p-6 space-y-4 shadow-[0_15px_35px_rgba(60,66,87,0.12),0_5px_15px_rgba(0,0,0,0.06)] border border-[#e3e8ee]">
            <div className="flex items-center justify-between border-b border-[#e3e8ee] pb-3">
              <div>
                <h2 className="text-base font-semibold text-[#1a1f36] flex items-center gap-2">
                  <Pencil className="w-4 h-4 text-[#635bff]" />
                  <span>Overwrite Hajri &amp; Attendance Record</span>
                </h2>
                <p className="text-[12.5px] text-[#697386] mt-0.5">
                  Worker:{' '}
                  <span className="font-medium text-[#1a1f36]">
                    {workers.find((w) => w.id === editingRecord.workerId)?.name || editingRecord.workerId}
                  </span>{' '}
                  ({editingRecord.date})
                </p>
              </div>

              <button
                onClick={() => setEditingRecord(null)}
                className="p-1 text-[#697386] hover:text-[#1a1f36] rounded-md hover:bg-[#f7f9fc]"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveEditSubmit} className="space-y-4 text-[13px]">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-[12.5px] text-[#3c4257] block mb-1">Check-In Time</label>
                  <input
                    type="text"
                    value={editCheckIn}
                    onChange={(e) => setEditCheckIn(e.target.value)}
                    placeholder="e.g. 10:12 AM"
                    className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                  />
                </div>

                <div>
                  <label className="font-medium text-[12.5px] text-[#3c4257] block mb-1">Check-Out Time</label>
                  <input
                    type="text"
                    value={editCheckOut}
                    onChange={(e) => setEditCheckOut(e.target.value)}
                    placeholder="e.g. 06:30 PM or -"
                    className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                  />
                </div>
              </div>

              {/* Quick Hajri Value Selector */}
              <div>
                <label className="font-medium text-[12.5px] text-[#3c4257] block mb-1.5">
                  Hajri Value (Presets or Custom) *
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2.5">
                  {[
                    { val: 1.0, label: '1.0 (Full Day)' },
                    { val: 0.5, label: '0.5 (Half Day)' },
                    { val: 0.25, label: '0.25 (Quarter)' },
                    { val: 1.5, label: '1.5 (Overtime)' },
                    { val: 2.0, label: '2.0 (Double)' },
                    { val: 0.0, label: '0.0 (Absent/Invalid)' },
                  ].map((item) => (
                    <button
                      key={item.val}
                      type="button"
                      onClick={() => {
                        setEditHajri(item.val);
                        if (item.val === 1.0) setEditHajriLabel('Normal');
                        else if (item.val === 0.5) setEditHajriLabel('Half Day');
                        else if (item.val === 1.5) setEditHajriLabel('Overtime');
                        else if (item.val === 0.0) setEditHajriLabel('Absent');
                        else setEditHajriLabel('Custom');
                      }}
                      className={`px-2.5 py-1 rounded-md text-[12px] font-medium border transition-colors ${
                        editHajri === item.val
                          ? 'bg-[#635bff] text-white border-[#635bff]'
                          : 'bg-[#f7f9fc] text-[#3c4257] border-[#e3e8ee] hover:bg-[#edf1f7]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11.5px] font-medium text-[#697386] block mb-1">Exact Hajri Number</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="5"
                      value={editHajri}
                      onChange={(e) => setEditHajri(parseFloat(e.target.value) || 0)}
                      className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] font-medium text-[#1a1f36] focus:outline-none focus:border-[#635bff] tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="text-[11.5px] font-medium text-[#697386] block mb-1">Hajri Label</label>
                    <input
                      type="text"
                      value={editHajriLabel}
                      onChange={(e) => setEditHajriLabel(e.target.value)}
                      placeholder="e.g. Normal, Overtime"
                      className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-[12.5px] text-[#3c4257] block mb-1">Attendance Status *</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] font-medium text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                  >
                    <option value="present">PRESENT (Verified / Normal)</option>
                    <option value="unmatched">UNMATCHED (Missing Checkout)</option>
                    <option value="absent">ABSENT</option>
                  </select>
                </div>

                <div>
                  <label className="font-medium text-[12.5px] text-[#3c4257] block mb-1">Duration / Worked Hours</label>
                  <input
                    type="text"
                    value={editWorkedHours}
                    onChange={(e) => setEditWorkedHours(e.target.value)}
                    placeholder="e.g. 8h 00m or In Progress"
                    className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                  />
                </div>
              </div>

              <div>
                <label className="font-medium text-[12.5px] text-[#3c4257] block mb-1">Reason for Overwrite (Optional)</label>
                <input
                  type="text"
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                  placeholder="e.g. Worker forgot checkout, manually verified by contractor"
                  className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                />
              </div>

              <div className="p-3 bg-amber-50/70 rounded-md border border-amber-200 flex items-start gap-2 text-[12px] text-amber-800">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  Overwriting will update the worker&apos;s daily Hajri and automatically re-calculate their Khata salary ledger.
                </span>
              </div>

              <div className="flex items-center gap-2 pt-3 border-t border-[#e3e8ee]">
                <button
                  type="button"
                  onClick={() => setEditingRecord(null)}
                  className="flex-1 py-2 rounded-md bg-white border border-[#d8dee4] text-[#3c4257] font-medium hover:bg-[#f7f9fc] transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="flex-1 py-2 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white font-medium transition-colors"
                >
                  {savingEdit ? 'Saving Overwrite...' : 'Save Overwrite'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Worker Profile Dossier Modal */}
      {selectedDossierWorker && (
        <WorkerProfileDossierModal
          worker={selectedDossierWorker}
          onClose={() => setSelectedDossierWorker(null)}
          onWorkerUpdated={loadAttendanceData}
        />
      )}
    </div>
  );
}

