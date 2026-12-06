'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Plus,
  Calendar,
  Building2,
  UserCheck,
  Users,
  Send,
  CheckCircle2,
  Pencil,
  Trash2,
  Search,
  X,
  FileText,
  MapPin,
  ExternalLink,
  Image as ImageIcon,
  Upload,
  Copy,
  Check,
} from 'lucide-react';
import { TasksService } from '@/services/tasks.service';
import { SitesService } from '@/services/sites.service';
import { SupervisorsService } from '@/services/supervisors.service';
import { WorkersService } from '@/services/workers.service';
import { getWorkerDisplayName, getTodayDateString } from '@/lib/formatters';
import type { TaskAssignment, TaskStatus, WorkerTaskDetail } from '@/types/task';
import type { Site } from '@/types/site';
import type { Supervisor } from '@/types/supervisor';
import type { Worker } from '@/types/worker';

export default function TasksPage() {
  const todayStr = getTodayDateString();
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);

  const [tasks, setTasks] = useState<TaskAssignment[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [supervisors, setSupervisors] = useState<Supervisor[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Search & Filter State
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [siteFilter, setSiteFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Modal State for Create / Edit Task
  const [showTaskModal, setShowTaskModal] = useState<boolean>(false);
  const [editingTask, setEditingTask] = useState<TaskAssignment | null>(null);

  // Company WhatsApp Logo Modal State
  const [showLogoModal, setShowLogoModal] = useState<boolean>(false);
  const [activeHeaderLogoUrl, setActiveHeaderLogoUrl] = useState<string>('');
  const [uploadingLogo, setUploadingLogo] = useState<boolean>(false);
  const [copiedLogoLink, setCopiedLogoLink] = useState<boolean>(false);

  // Form Fields
  const [formTitle, setFormTitle] = useState<string>('');
  const [formDescription, setFormDescription] = useState<string>('');
  const [formDate, setFormDate] = useState<string>(todayStr);
  const [formOverallCompletionDate, setFormOverallCompletionDate] = useState<string>(todayStr);
  const [formSiteId, setFormSiteId] = useState<string>('');
  const [formSupervisorId, setFormSupervisorId] = useState<string>('');
  const [formSupervisorTasks, setFormSupervisorTasks] = useState<string>('');
  const [formSelectedWorkerIds, setFormSelectedWorkerIds] = useState<string[]>([]);
  const [formWorkerTasksMap, setFormWorkerTasksMap] = useState<Record<string, string>>({});
  const [formWorkerCompletionDateMap, setFormWorkerCompletionDateMap] = useState<Record<string, string>>({});
  const [formContactName, setFormContactName] = useState<string>('Contractor Admin');
  const [formContactPhone, setFormContactPhone] = useState<string>('');
  const [formMapLink, setFormMapLink] = useState<string>('');
  const [formLocationLandmark, setFormLocationLandmark] = useState<string>('');
  const [workerSearchTerm, setWorkerSearchTerm] = useState<string>('');

  // Processing Action States
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [notifyingWorkerId, setNotifyingWorkerId] = useState<string | null>(null);
  const [notifyingSupervisorTaskId, setNotifyingSupervisorTaskId] = useState<string | null>(null);
  const [dispatchingAllTaskId, setDispatchingAllTaskId] = useState<string | null>(null);
  const [notificationStatus, setNotificationStatus] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  // Load Data
  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [tasksData, sitesData, supervisorsData, workersData] = await Promise.all([
        TasksService.getTasks({ date: selectedDate }),
        SitesService.getSites(),
        SupervisorsService.getSupervisors(),
        WorkersService.getWorkers(),
      ]);

      setTasks(tasksData);
      setSites(sitesData);
      setSupervisors(supervisorsData);
      setWorkers(workersData);

      // Pre-fill default site and supervisor if creating first time
      setFormSiteId((prev) => prev || (sitesData[0] ? sitesData[0].id : ''));
      setFormSupervisorId((prev) => prev || (supervisorsData[0] ? supervisorsData[0].id : ''));
    } catch (err) {
      console.error('Failed to load tasks data:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedDate]);

  const fetchHeaderLogo = useCallback(async () => {
    try {
      const res = await fetch('/api/company/header-logo');
      const data = await res.json();
      if (data.success && data.headerImageUrl) {
        setActiveHeaderLogoUrl(data.headerImageUrl);
      }
    } catch (e) {
      console.error('Failed to fetch company header logo:', e);
    }
  }, []);

  useEffect(() => {
    loadData();
    fetchHeaderLogo();
  }, [loadData, fetchHeaderLogo]);

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingLogo(true);
    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch('/api/company/header-logo', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();
      if (data.success && data.headerImageUrl) {
        setActiveHeaderLogoUrl(data.headerImageUrl);
        setNotificationStatus({
          msg: '✅ Company logo uploaded successfully & active for Meta WhatsApp templates!',
          type: 'success',
        });
      } else {
        setNotificationStatus({
          msg: `❌ Logo upload failed: ${data.error || 'Unknown error'}`,
          type: 'error',
        });
      }
    } catch (err: any) {
      setNotificationStatus({
        msg: `❌ Logo upload error: ${err?.message || 'Upload failed'}`,
        type: 'error',
      });
    } finally {
      setUploadingLogo(false);
    }
  };

  // Reset Form
  const resetForm = () => {
    setEditingTask(null);
    setFormTitle('');
    setFormDescription('');
    setFormDate(selectedDate || todayStr);
    setFormOverallCompletionDate(selectedDate || todayStr);
    setFormSiteId(sites[0]?.id || '');
    setFormSupervisorId(supervisors[0]?.id || '');
    setFormSupervisorTasks('');
    setFormSelectedWorkerIds([]);
    setFormWorkerTasksMap({});
    setFormWorkerCompletionDateMap({});
    setFormContactName('Contractor Admin');
    setFormContactPhone('');
    setFormMapLink('');
    setFormLocationLandmark('');
    setWorkerSearchTerm('');
  };

  // Open Edit Modal
  const handleOpenEditModal = (task: TaskAssignment) => {
    setEditingTask(task);
    setFormTitle(task.title);
    setFormDescription(task.description);
    setFormDate(task.date);
    setFormOverallCompletionDate(task.completionDate || task.completionTime || task.date || selectedDate || todayStr);
    setFormSiteId(task.siteId);
    setFormSupervisorId(task.supervisorId);
    setFormSupervisorTasks(task.supervisorTasks || '');
    setFormSelectedWorkerIds(task.assignedWorkerIds || []);

    // Map per-worker task details if available
    const tasksMap: Record<string, string> = {};
    const compDatesMap: Record<string, string> = {};
    if (task.workerDetails && task.workerDetails.length > 0) {
      task.workerDetails.forEach((wd) => {
        tasksMap[wd.workerId] = wd.tasks || '';
        compDatesMap[wd.workerId] = wd.completionDate || task.date || selectedDate;
      });
    }
    setFormWorkerTasksMap(tasksMap);
    setFormWorkerCompletionDateMap(compDatesMap);

    setFormContactName(task.contactPersonName || 'Contractor Admin');
    setFormContactPhone(task.contactPersonPhone || '');
    setFormMapLink(task.mapLink || '');
    setFormLocationLandmark(task.locationLandmark || '');
    setShowTaskModal(true);
  };

  // Submit Create or Edit Form
  const handleSubmitTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) {
      alert('Please enter a task title');
      return;
    }
    if (!formSiteId) {
      alert('Please select a site');
      return;
    }

    setSubmitting(true);
    try {
      const selectedSite = sites.find((s) => s.id === formSiteId);
      const foundSupervisor = supervisors.find((sup) => sup.id === formSupervisorId);
      const foundWorkerSup = workers.find((w) => w.id === formSupervisorId);

      const supervisorName = foundSupervisor
        ? foundSupervisor.name
        : foundWorkerSup
          ? getWorkerDisplayName(foundWorkerSup)
          : 'Supervisor';

      const supervisorPhone = foundSupervisor?.phone || foundSupervisor?.whatsappNumber || foundWorkerSup?.phone || '';

      const assignedWorkerNames = formSelectedWorkerIds.map((id) => {
        const w = workers.find((wrk) => wrk.id === id);
        return w ? getWorkerDisplayName(w) : id;
      });

      const assignedWorkerPhones = formSelectedWorkerIds.map((id) => {
        const w = workers.find((wrk) => wrk.id === id);
        return w?.phone || '';
      });

      const workerDetails: WorkerTaskDetail[] = formSelectedWorkerIds.map((wId) => {
        const w = workers.find((wrk) => wrk.id === wId);
        const existingDetail = editingTask?.workerDetails?.find((wd) => wd.workerId === wId);

        return {
          workerId: wId,
          workerName: w ? getWorkerDisplayName(w) : wId,
          workerPhone: w?.phone || '',
          tasks: (formWorkerTasksMap[wId] || formDescription || '').trim(),
          completionDate: formWorkerCompletionDateMap[wId] || formOverallCompletionDate || formDate,
          notified: existingDetail?.notified || false,
          notifiedAt: existingDetail?.notifiedAt || null,
        };
      });

      const taskData = {
        title: formTitle,
        description: formDescription,
        siteId: formSiteId,
        siteName: selectedSite?.name || 'Site',
        date: formDate,
        completionDate: formOverallCompletionDate,
        completionTime: formOverallCompletionDate,
        supervisorId: formSupervisorId,
        supervisorName,
        supervisorPhone,
        supervisorTasks: formSupervisorTasks,
        workerDetails,
        assignedWorkerIds: formSelectedWorkerIds,
        assignedWorkerNames,
        assignedWorkerPhones,
        contactPersonName: formContactName,
        contactPersonPhone: formContactPhone,
        mapLink: formMapLink.trim(),
        locationLandmark: formLocationLandmark.trim(),
        status: editingTask ? editingTask.status : ('draft' as TaskStatus),
      };

      if (editingTask) {
        await TasksService.updateTask(editingTask.id, taskData);
      } else {
        await TasksService.createTask(taskData);
      }

      setShowTaskModal(false);
      resetForm();
      await loadData();
    } catch (err) {
      console.error('Failed to save task:', err);
      alert('Failed to save task. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  // Notify Single Worker (or all workers) via WhatsApp WITHOUT notifying supervisor
  const handleNotifyWorker = async (task: TaskAssignment, workerId: string = 'all') => {
    setNotifyingWorkerId(`${task.id}_${workerId}`);
    setNotificationStatus(null);
    try {
      const res = await TasksService.notifyWorkerViaWhatsApp(task.id, workerId, task.organizationId);
      if (res.success) {
        setNotificationStatus({
          msg: `✅ WhatsApp Task message sent to worker(s)! (${res.notifiedCount} delivered)`,
          type: 'success',
        });
      } else {
        setNotificationStatus({
          msg: `⚠️ Notifications warning: ${res.errors.join(', ')}`,
          type: 'error',
        });
      }
      await loadData();
    } catch (err: any) {
      console.error('Failed to dispatch worker task notification:', err);
      setNotificationStatus({
        msg: `❌ Error sending WhatsApp message: ${err?.message || 'Failed to dispatch'}`,
        type: 'error',
      });
    } finally {
      setNotifyingWorkerId(null);
    }
  };

  // Notify Supervisor Master Deployment Order (Single Consolidated Message)
  const handleNotifySupervisor = async (task: TaskAssignment) => {
    setNotifyingSupervisorTaskId(task.id);
    setNotificationStatus(null);
    try {
      const res = await TasksService.notifySupervisorViaWhatsApp(task.id, task.organizationId);
      if (res.success) {
        setNotificationStatus({
          msg: `✅ Master Team Deployment Order sent to Supervisor ${task.supervisorName} via WhatsApp!`,
          type: 'success',
        });
      } else {
        setNotificationStatus({
          msg: `⚠️ Supervisor notification warning: ${res.errors.join(', ')}`,
          type: 'error',
        });
      }
      await loadData();
    } catch (err: any) {
      console.error('Failed to dispatch supervisor master deployment order:', err);
      setNotificationStatus({
        msg: `❌ Error sending WhatsApp to supervisor: ${err?.message || 'Failed to dispatch'}`,
        type: 'error',
      });
    } finally {
      setNotifyingSupervisorTaskId(null);
    }
  };

  // 1-Click Consolidated Dispatch: Notifies all assigned workers first, then sends Master Summary Order to Supervisor automatically
  const handleDispatchAll = async (task: TaskAssignment) => {
    setDispatchingAllTaskId(task.id);
    setNotificationStatus(null);
    try {
      // Step 1: Send WhatsApp to all assigned workers
      const workerRes = await TasksService.notifyWorkerViaWhatsApp(task.id, 'all', task.organizationId);

      // Step 2: Send Master Summary WhatsApp to Supervisor
      const supRes = await TasksService.notifySupervisorViaWhatsApp(task.id, task.organizationId);

      const isSuccess = workerRes.success || supRes.success;
      const totalDelivered = (workerRes.notifiedCount || 0) + (supRes.notifiedCount || 0);

      if (isSuccess) {
        setNotificationStatus({
          msg: `🚀 1-Click Dispatch Complete! Sent individual task messages to workers (${workerRes.notifiedCount || 0} delivered) and Master Order to Supervisor ${task.supervisorName || 'Duty Lead'}!`,
          type: 'success',
        });
      } else {
        const errors = [...(workerRes.errors || []), ...(supRes.errors || [])];
        setNotificationStatus({
          msg: `⚠️ 1-Click Dispatch Warning (${totalDelivered} delivered): ${errors.join(', ')}`,
          type: 'error',
        });
      }
      await loadData();
    } catch (err: any) {
      console.error('Failed 1-click dispatch:', err);
      setNotificationStatus({
        msg: `❌ Error in 1-Click Dispatch: ${err?.message || 'Failed to dispatch'}`,
        type: 'error',
      });
    } finally {
      setDispatchingAllTaskId(null);
    }
  };

  // Toggle Task Completion Status
  const handleToggleComplete = async (task: TaskAssignment) => {
    const newStatus: TaskStatus = task.status === 'completed' ? 'notified' : 'completed';
    try {
      await TasksService.updateTask(task.id, { status: newStatus });
      await loadData();
    } catch (err) {
      console.error('Failed to update task status:', err);
    }
  };

  // Delete Task
  const handleDeleteTask = async (taskId: string) => {
    if (!confirm('Are you sure you want to delete this task?')) return;
    try {
      await TasksService.deleteTask(taskId);
      await loadData();
    } catch (err) {
      console.error('Failed to delete task:', err);
    }
  };

  // Filter Tasks
  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      const matchesSearch =
        t.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        t.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
        t.siteName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        t.supervisorName.toLowerCase().includes(searchTerm.toLowerCase());

      const matchesSite = siteFilter === 'all' || t.siteId === siteFilter;
      const matchesStatus = statusFilter === 'all' || t.status === statusFilter;

      return matchesSearch && matchesSite && matchesStatus;
    });
  }, [tasks, searchTerm, siteFilter, statusFilter]);

  // Helper to determine precise notification target status & badge
  const getTaskNotificationScope = useCallback((task: TaskAssignment) => {
    if (task.status === 'completed') {
      return {
        label: 'Completed',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
    }

    const isSup = Boolean(task.supervisorNotified);
    const workerDetails = task.workerDetails || [];
    const totalWorkers = workerDetails.length || task.assignedWorkerIds.length;
    const notifiedWorkers = workerDetails.filter((w) => w.notified).length;

    if (isSup && totalWorkers > 0 && notifiedWorkers === totalWorkers) {
      return {
        label: 'Supervisor + All Workers',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
    }
    if (isSup && notifiedWorkers > 0) {
      return {
        label: `Sup + Workers (${notifiedWorkers}/${totalWorkers})`,
        badgeClass: 'bg-teal-50 text-teal-700 border-teal-200',
      };
    }
    if (isSup && (totalWorkers === 0 || notifiedWorkers === 0)) {
      return {
        label: 'Supervisor Only',
        badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      };
    }
    if (!isSup && totalWorkers > 0 && notifiedWorkers === totalWorkers) {
      return {
        label: 'All Workers Only',
        badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
      };
    }
    if (!isSup && notifiedWorkers > 0) {
      return {
        label: `Workers Only (${notifiedWorkers}/${totalWorkers})`,
        badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
      };
    }

    return {
      label: 'Draft (Unsent)',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    };
  }, []);

  // Group filtered tasks into Sections: Draft (Unsent), Notified & Active, Completed
  const { draftTasks, notifiedTasks, completedTasks } = useMemo(() => {
    const draft: TaskAssignment[] = [];
    const notified: TaskAssignment[] = [];
    const completed: TaskAssignment[] = [];

    filteredTasks.forEach((t) => {
      if (t.status === 'completed') {
        completed.push(t);
        return;
      }
      const hasNotifiedWorker = t.workerDetails?.some((w) => w.notified);
      const isNotified = t.supervisorNotified || hasNotifiedWorker || t.status === 'notified';

      if (isNotified) {
        notified.push(t);
      } else {
        draft.push(t);
      }
    });

    return { draftTasks: draft, notifiedTasks: notified, completedTasks: completed };
  }, [filteredTasks]);

  // Metrics Computation
  const metrics = useMemo(() => {
    const total = tasks.length;
    const notified = tasks.filter((t) => t.status === 'notified' || t.supervisorNotified).length;
    const completed = tasks.filter((t) => t.status === 'completed').length;
    const assignedWorkersCount = new Set(tasks.flatMap((t) => t.assignedWorkerIds)).size;

    return { total, notified, completed, assignedWorkersCount };
  }, [tasks]);

  // Filtered Workers for Modal Selection
  const modalFilteredWorkers = useMemo(() => {
    return workers.filter((w) => {
      const name = getWorkerDisplayName(w).toLowerCase();
      const code = (w.workerCode || '').toLowerCase();
      const query = workerSearchTerm.toLowerCase();
      return name.includes(query) || code.includes(query);
    });
  }, [workers, workerSearchTerm]);

  return (
    <div className="max-w-6xl w-full mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6 min-w-0 overflow-x-hidden">
      {/* Top Banner Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-[#e3e8ee] pb-4 min-w-0 w-full">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-semibold text-[#1a1f36] tracking-tight">
            Task Management &amp; Labour Dispatch
          </h1>
          <p className="text-[13px] text-[#4f566b] mt-0.5 break-words">
            Assign individual tasks to workers, notify labours via WhatsApp, and dispatch a Master Summary to supervisors.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
          <button
            onClick={() => setShowLogoModal(true)}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-white hover:bg-[#f7f9fc] text-[#3c4257] border border-[#d8dee4] font-medium text-[12.5px] transition-colors"
          >
            <ImageIcon className="w-3.5 h-3.5 text-[#697386]" />
            <span>WhatsApp Logo</span>
          </button>

          <button
            onClick={() => {
              resetForm();
              setShowTaskModal(true);
            }}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white font-medium text-[13px] transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Create New Task</span>
          </button>
        </div>
      </div>

      {/* Notification Toast */}
      {notificationStatus && (
        <div
          className={`p-3.5 rounded-md border flex items-center justify-between text-[13px] font-medium min-w-0 ${notificationStatus.type === 'success'
            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
            : 'bg-amber-50 text-amber-800 border-amber-200'
            }`}
        >
          <span className="break-words min-w-0 flex-1">{notificationStatus.msg}</span>
          <button onClick={() => setNotificationStatus(null)} className="p-1 hover:bg-black/5 rounded shrink-0 ml-2">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Summary Metrics Top Strip */}
      <div className="border border-[#e3e8ee] rounded-lg bg-white grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-[#e3e8ee] w-full min-w-0">
        <div className="p-4 space-y-1 min-w-0">
          <div className="text-[12.5px] font-medium text-[#4f566b] truncate">Total tasks</div>
          <div className="text-2xl font-semibold text-[#1a1f36] tabular-nums">{metrics.total}</div>
        </div>

        <div className="p-4 space-y-1 min-w-0">
          <div className="text-[12.5px] font-medium text-[#4f566b] truncate">Workers assigned</div>
          <div className="text-2xl font-semibold text-[#1a1f36] tabular-nums">{metrics.assignedWorkersCount}</div>
        </div>

        <div className="p-4 space-y-1 min-w-0">
          <div className="text-[12.5px] font-medium text-[#4f566b] truncate">WhatsApp sent</div>
          <div className="text-2xl font-semibold text-[#1a1f36] tabular-nums">{metrics.notified}</div>
        </div>

        <div className="p-4 space-y-1 min-w-0">
          <div className="text-[12.5px] font-medium text-[#4f566b] truncate">Completed</div>
          <div className="text-2xl font-semibold text-emerald-700 tabular-nums">{metrics.completed}</div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="border border-[#e3e8ee] rounded-lg bg-white p-4 w-full min-w-0 max-w-full overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full min-w-0">
          <div className="flex items-center gap-2 min-w-0 w-full sm:w-auto">
            <Calendar className="w-4 h-4 text-[#8792a2] shrink-0" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full sm:w-auto px-3 py-1.5 rounded-md bg-white border border-[#d8dee4] text-[13px] font-medium text-[#1a1f36] focus:outline-none focus:border-[#635bff] min-w-0"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 flex-1 max-w-xl w-full min-w-0">
            <div className="relative w-full min-w-0">
              <Search className="w-3.5 h-3.5 text-[#8792a2] absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search tasks..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff] min-w-0"
              />
            </div>

            <select
              value={siteFilter}
              onChange={(e) => setSiteFilter(e.target.value)}
              className="w-full px-3 py-1.5 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#3c4257] focus:outline-none focus:border-[#635bff] truncate min-w-0"
            >
              <option value="all">All Sites</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-3 py-1.5 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#3c4257] focus:outline-none focus:border-[#635bff] truncate min-w-0"
            >
              <option value="all">All Status</option>
              <option value="draft">Draft</option>
              <option value="notified">Notified</option>
              <option value="completed">Completed</option>
            </select>
          </div>
        </div>
      </div>

      {/* Tasks Grid List Rendered in 3 Sections: Drafts -> Notified -> Completed */}
      {(() => {
        const renderTaskCard = (task: TaskAssignment) => {
          const isSupervisorNotifying = notifyingSupervisorTaskId === task.id;
          const workerDetails = task.workerDetails || [];
          const scope = getTaskNotificationScope(task);

          return (
            <div
              key={task.id}
              className="border border-[#e3e8ee] rounded-lg bg-white p-5 space-y-4 flex flex-col justify-between hover:border-[#cbd5e1] transition-colors w-full min-w-0 overflow-hidden"
            >
              <div className="space-y-3 min-w-0">
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[14.5px] font-semibold text-[#1a1f36] leading-snug break-words">{task.title}</h3>
                    <div className="flex items-center gap-2 mt-1 text-[12px] text-[#4f566b] min-w-0 flex-wrap">
                      <div className="flex items-center gap-1 min-w-0">
                        <Building2 className="w-3.5 h-3.5 shrink-0 text-[#697386]" />
                        <span className="truncate font-medium">{task.siteName}</span>
                      </div>
                      {(task.completionDate || task.completionTime) && (
                        <span className="text-[11px] font-medium text-[#4f566b] bg-[#f7f9fc] border border-[#e3e8ee] px-2 py-0.5 rounded inline-flex items-center gap-1 shrink-0 tabular-nums">
                          <Calendar className="w-3 h-3 text-[#697386]" />
                          <span>Due: {task.completionDate || task.completionTime}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <span className={`px-2 py-0.5 rounded text-[11px] font-medium border shrink-0 ${scope.badgeClass}`}>
                    {scope.label}
                  </span>
                </div>

                {(task.locationLandmark || task.mapLink) && (
                  <div className="p-2.5 rounded-md bg-[#f7f9fc] border border-[#e3e8ee] text-[12px] space-y-1 min-w-0">
                    {task.locationLandmark && (
                      <div className="flex items-center gap-1.5 text-[#3c4257] break-words min-w-0">
                        <Building2 className="w-3.5 h-3.5 text-[#697386] shrink-0" />
                        <span><strong className="font-medium text-[#1a1f36]">Landmark:</strong> {task.locationLandmark}</span>
                      </div>
                    )}
                    {task.mapLink && (
                      <div className="flex items-center gap-1.5 min-w-0">
                        <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <a
                          href={task.mapLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-medium text-[#635bff] hover:text-[#5469d4] hover:underline text-[12px] truncate flex items-center gap-1"
                        >
                          <span>Open Site GPS Location on Google Maps</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      </div>
                    )}
                  </div>
                )}

                <div className="p-3 rounded-md bg-[#f7f9fc] border border-[#e3e8ee] text-[12.5px] text-[#3c4257] leading-relaxed whitespace-pre-line max-h-28 overflow-y-auto break-words min-w-0">
                  {task.description}
                </div>

                <div className="p-3 rounded-md bg-[#f7f9fc] border border-[#e3e8ee] text-[12px] space-y-1">
                  <div className="flex items-center justify-between font-medium text-[#1a1f36]">
                    <span className="flex items-center gap-1.5 text-[#4f566b]">
                      <UserCheck className="w-3.5 h-3.5 text-[#697386]" />
                      <span>Supervisor:</span>
                    </span>
                    <span>{task.supervisorName}</span>
                  </div>
                  <div className="text-[11.5px] text-[#697386] font-mono flex items-center justify-between">
                    <span>{task.supervisorPhone || 'No phone'}</span>
                    <span className="font-sans font-medium">
                      {task.supervisorNotified ? (
                        <span className="text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">Notified</span>
                      ) : (
                        <span className="text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded">Pending</span>
                      )}
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[12.5px]">
                    <span className="font-medium text-[#1a1f36] flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-[#697386]" />
                      <span>Labours Assigned ({workerDetails.length || task.assignedWorkerNames.length})</span>
                    </span>
                    <button
                      onClick={() => handleNotifyWorker(task, 'all')}
                      disabled={Boolean(notifyingWorkerId)}
                      className="text-[11.5px] font-medium text-[#635bff] hover:text-[#5469d4]"
                    >
                      Notify all workers
                    </button>
                  </div>

                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {workerDetails.length > 0
                      ? workerDetails.map((wd) => {
                        const isNotifyingThisWorker = notifyingWorkerId === `${task.id}_${wd.workerId}`;

                        return (
                          <div
                            key={wd.workerId}
                            className="p-2.5 rounded-md border border-[#e3e8ee] bg-white text-[12px] space-y-1"
                          >
                            <div className="flex items-center justify-between gap-1">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="font-medium text-[#1a1f36] truncate">{wd.workerName}</span>
                                {wd.notified ? (
                                  <span className="text-[10.5px] font-medium text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded shrink-0">
                                    Sent
                                  </span>
                                ) : (
                                  <span className="text-[10.5px] font-medium text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded shrink-0">
                                    Unsent
                                  </span>
                                )}
                              </div>
                              <button
                                onClick={() => handleNotifyWorker(task, wd.workerId)}
                                disabled={isNotifyingThisWorker}
                                className="px-2 py-0.5 rounded bg-white hover:bg-[#f7f9fc] text-[#3c4257] font-medium text-[11px] border border-[#d8dee4] flex items-center gap-1 transition-colors shrink-0 ml-auto"
                              >
                                <Send className="w-2.5 h-2.5 text-[#697386]" />
                                <span>{isNotifyingThisWorker ? 'Sending...' : 'Notify'}</span>
                              </button>
                            </div>

                            {wd.completionDate && (
                              <div className="text-[11px] text-[#697386] flex items-center gap-1 mt-0.5 tabular-nums">
                                <Calendar className="w-3 h-3 shrink-0" />
                                <span>Target: {wd.completionDate}</span>
                              </div>
                            )}

                            <div className="text-[12px] text-[#4f566b] whitespace-pre-line bg-[#f7f9fc] p-2 rounded border border-[#e3e8ee]">
                              {wd.tasks || task.description}
                            </div>
                          </div>
                        );
                      })
                      : task.assignedWorkerNames.map((wName, idx) => (
                        <div key={idx} className="p-2 rounded-md border border-[#e3e8ee] bg-white text-[12px] flex items-center justify-between">
                          <span className="font-medium text-[#1a1f36]">{wName}</span>
                          <span className="text-[11px] text-[#697386]">Default task</span>
                        </div>
                      ))}
                  </div>
                </div>
              </div>

              {/* Card Actions Footer */}
              <div className="pt-3 border-t border-[#e3e8ee] space-y-2">
                <button
                  onClick={() => handleDispatchAll(task)}
                  disabled={dispatchingAllTaskId === task.id || isSupervisorNotifying || Boolean(notifyingWorkerId)}
                  className="w-full py-2 px-3 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white font-medium text-[12.5px] flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {dispatchingAllTaskId === task.id
                      ? 'Dispatching to Workers & Supervisor...'
                      : 'Dispatch All (Workers + Supervisor)'}
                  </span>
                </button>

                <div className="flex items-center justify-between gap-1.5 pt-1 text-[12px]">
                  <button
                    onClick={() => handleNotifySupervisor(task)}
                    disabled={isSupervisorNotifying || dispatchingAllTaskId === task.id}
                    className="px-2.5 py-1.5 rounded-md bg-white hover:bg-[#f7f9fc] text-[#3c4257] border border-[#d8dee4] font-medium text-[11.5px] flex items-center gap-1 transition-colors shrink-0"
                    title="Notify Supervisor Only with Master Summary Order"
                  >
                    <span>{isSupervisorNotifying ? 'Sending...' : 'Supervisor Only'}</span>
                  </button>

                  <button
                    onClick={() => handleToggleComplete(task)}
                    className={`flex-1 py-1.5 px-2 rounded-md border font-medium text-[11.5px] transition-colors truncate ${task.status === 'completed'
                      ? 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                      : 'bg-white text-[#3c4257] border-[#d8dee4] hover:bg-[#f7f9fc]'
                      }`}
                  >
                    {task.status === 'completed' ? 'Reopen' : 'Mark Complete'}
                  </button>

                  <button
                    onClick={() => handleOpenEditModal(task)}
                    className="p-1.5 rounded-md bg-white hover:bg-[#f7f9fc] border border-[#d8dee4] text-[#697386] hover:text-[#1a1f36] shrink-0"
                    title="Edit Task"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>

                  <button
                    onClick={() => handleDeleteTask(task.id)}
                    className="p-1.5 rounded-md bg-white hover:bg-rose-50 border border-[#d8dee4] text-[#697386] hover:text-rose-600 shrink-0"
                    title="Delete Task"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        };

        if (loading) {
          return <div className="py-16 text-center text-[13px] text-[#697386]">Loading tasks...</div>;
        }

        if (filteredTasks.length === 0) {
          return (
            <div className="border border-[#e3e8ee] rounded-lg bg-white p-12 text-center space-y-2">
              <FileText className="w-8 h-8 text-[#8792a2] mx-auto" />
              <h3 className="text-[14px] font-semibold text-[#1a1f36]">No tasks found for {selectedDate}</h3>
              <p className="text-[13px] text-[#697386] max-w-md mx-auto">
                Click &quot;Create New Task&quot; above to assign tasks to your supervisors and worker teams for this site.
              </p>
            </div>
          );
        }

        return (
          <div className="space-y-8 min-w-0 w-full">
            {draftTasks.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-[#e3e8ee]">
                  <div className="flex items-center gap-2 font-semibold text-[14px] text-[#1a1f36]">
                    <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                    <span>Pending Draft Tasks ({draftTasks.length})</span>
                    <span className="text-[11px] font-medium text-amber-800 bg-amber-50 px-2 py-0.5 rounded hidden sm:inline">
                      Pending WhatsApp Dispatch
                    </span>
                  </div>
                  <span className="text-[12px] text-[#697386] tabular-nums">
                    {draftTasks.length} {draftTasks.length === 1 ? 'task' : 'tasks'} waiting
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 w-full min-w-0">
                  {draftTasks.map(renderTaskCard)}
                </div>
              </div>
            )}

            {notifiedTasks.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-[#e3e8ee]">
                  <div className="flex items-center gap-2 font-semibold text-[14px] text-[#1a1f36]">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                    <span>Dispatched &amp; Notified Tasks ({notifiedTasks.length})</span>
                  </div>
                  <span className="text-[12px] text-[#697386] tabular-nums">
                    {notifiedTasks.length} active {notifiedTasks.length === 1 ? 'task' : 'tasks'}
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 w-full min-w-0">
                  {notifiedTasks.map(renderTaskCard)}
                </div>
              </div>
            )}

            {completedTasks.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-[#e3e8ee]">
                  <div className="flex items-center gap-2 font-semibold text-[14px] text-[#1a1f36]">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Completed Tasks ({completedTasks.length})</span>
                  </div>
                  <span className="text-[12px] text-[#697386] tabular-nums">
                    {completedTasks.length} finished {completedTasks.length === 1 ? 'task' : 'tasks'}
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 w-full min-w-0">
                  {completedTasks.map(renderTaskCard)}
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* Create / Edit Task Modal */}
      {showTaskModal && (
        <div className="fixed inset-0 z-50 bg-[#1a1f36]/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="max-w-3xl w-full bg-white rounded-lg p-6 space-y-4 shadow-[0_15px_35px_rgba(60,66,87,0.12),0_5px_15px_rgba(0,0,0,0.06)] border border-[#e3e8ee] max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#e3e8ee] pb-3">
              <div>
                <h2 className="text-base font-semibold text-[#1a1f36]">
                  {editingTask ? 'Edit Work Task Assignment' : 'Create Daily Work Task Assignment'}
                </h2>
                <p className="text-[12px] text-[#697386] mt-0.5">
                  Assign individual specific tasks to labours and supervisor with decoupled WhatsApp dispatch.
                </p>
              </div>

              <button
                onClick={() => {
                  setShowTaskModal(false);
                  resetForm();
                }}
                className="p-1 text-[#697386] hover:text-[#1a1f36] rounded-md hover:bg-[#f7f9fc]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitTask} className="space-y-4 text-[13px]">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div className="md:col-span-2">
                  <label className="font-medium text-[12.5px] text-[#3c4257] block mb-1">General Work Title *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 4th Floor Shuttering & Rebar Binding"
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                  />
                </div>

                <div>
                  <label className="font-medium text-[12.5px] text-[#3c4257] block mb-1">Assignment Date *</label>
                  <input
                    type="date"
                    required
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                  />
                </div>

                <div>
                  <label className="font-medium text-[12.5px] text-[#3c4257] block mb-1">Overall Completion Date *</label>
                  <input
                    type="date"
                    required
                    value={formOverallCompletionDate}
                    onChange={(e) => setFormOverallCompletionDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-[12.5px] text-[#3c4257] block mb-1">Construction Site *</label>
                  <select
                    value={formSiteId}
                    onChange={(e) => {
                      const newSiteId = e.target.value;
                      setFormSiteId(newSiteId);
                      const site = sites.find((s) => s.id === newSiteId);
                      if (site) {
                        if (site.address && !formLocationLandmark) {
                          setFormLocationLandmark(site.address);
                        }
                        if (site.latitude && site.longitude && !formMapLink) {
                          setFormMapLink(`https://maps.google.com/?q=${site.latitude},${site.longitude}`);
                        }
                      }
                    }}
                    className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                  >
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-medium text-[12.5px] text-[#3c4257] block mb-1">Supervisor on Duty *</label>
                  <select
                    value={formSupervisorId}
                    onChange={(e) => setFormSupervisorId(e.target.value)}
                    className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                  >
                    <optgroup label="Supervisors List">
                      {supervisors.map((sup) => (
                        <option key={`sup_${sup.id}`} value={sup.id}>
                          {sup.name} ({sup.phone || 'No phone'})
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="All Workers List">
                      {workers.map((w) => (
                        <option key={`wrk_${w.id}`} value={w.id}>
                          {getWorkerDisplayName(w)} ({w.phone || 'No phone'})
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3 rounded-md bg-[#f7f9fc] border border-[#e3e8ee]">
                <div>
                  <label className="font-medium text-[12.5px] text-[#3c4257] flex items-center gap-1.5 mb-1">
                    <MapPin className="w-3.5 h-3.5 text-[#697386]" />
                    <span>Google Maps GPS Link</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. https://maps.google.com/?q=26.8467,80.9462"
                    value={formMapLink}
                    onChange={(e) => setFormMapLink(e.target.value)}
                    className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] focus:outline-none focus:border-[#635bff] placeholder:text-[#8792a2]"
                  />
                </div>

                <div>
                  <label className="font-medium text-[12.5px] text-[#3c4257] flex items-center gap-1.5 mb-1">
                    <Building2 className="w-3.5 h-3.5 text-[#697386]" />
                    <span>Landmark / Address</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Behind HDFC Bank, 3rd Floor, Plot #42"
                    value={formLocationLandmark}
                    onChange={(e) => setFormLocationLandmark(e.target.value)}
                    className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] focus:outline-none focus:border-[#635bff] placeholder:text-[#8792a2]"
                  />
                </div>
              </div>

              <div>
                <label className="font-medium text-[12.5px] text-[#3c4257] block mb-1">
                  General Task Overview (Default tasks if worker tasks not specified)
                </label>
                <textarea
                  rows={2}
                  placeholder={`1. Complete column shuttering by 1 PM\n2. Tie rebar mesh`}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                />
              </div>

              <div>
                <label className="font-medium text-[12.5px] text-[#3c4257] block mb-1">
                  Supervisor Directives / Special Instructions (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Verify material arrival and check safety helmets at gate"
                  value={formSupervisorTasks}
                  onChange={(e) => setFormSupervisorTasks(e.target.value)}
                  className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                />
              </div>

              <div className="space-y-3 border-t border-[#e3e8ee] pt-3">
                <div className="flex items-center justify-between">
                  <label className="font-medium text-[13px] text-[#1a1f36]">
                    Assign Labours &amp; Individual Tasks ({formSelectedWorkerIds.length} Selected)
                  </label>
                  <span className="text-[11.5px] text-[#697386]">Specify custom tasks per worker below</span>
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#8792a2] absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="Filter workers to assign..."
                    value={workerSearchTerm}
                    onChange={(e) => setWorkerSearchTerm(e.target.value)}
                    className="w-full pl-9 pr-3 py-1.5 rounded-md bg-white border border-[#d8dee4] text-[12.5px]"
                  />
                </div>

                <div className="max-h-36 overflow-y-auto border border-[#e3e8ee] rounded-md p-3 grid grid-cols-1 sm:grid-cols-2 gap-2 bg-[#f7f9fc]">
                  {modalFilteredWorkers.map((worker) => {
                    const isSelected = formSelectedWorkerIds.includes(worker.id);
                    return (
                      <label
                        key={worker.id}
                        className={`flex items-center gap-2 p-2 rounded-md border cursor-pointer transition-colors ${isSelected
                          ? 'bg-white border-[#635bff] text-[#1a1f36] font-medium'
                          : 'bg-white border-[#e3e8ee] hover:bg-[#fafbfc] text-[#3c4257]'
                          }`}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setFormSelectedWorkerIds([...formSelectedWorkerIds, worker.id]);
                            } else {
                              setFormSelectedWorkerIds(formSelectedWorkerIds.filter((id) => id !== worker.id));
                            }
                          }}
                          className="rounded text-[#635bff] focus:ring-[#635bff]"
                        />
                        <span className="text-[12.5px]">{getWorkerDisplayName(worker)}</span>
                      </label>
                    );
                  })}
                </div>

                {formSelectedWorkerIds.length > 0 && (
                  <div className="space-y-2 pt-2">
                    <label className="font-medium text-[#1a1f36] text-[12.5px] block">
                      Per-Worker Individual Tasks &amp; Completion Date:
                    </label>
                    <div className="space-y-2.5 max-h-52 overflow-y-auto pr-1">
                      {formSelectedWorkerIds.map((wId) => {
                        const worker = workers.find((w) => w.id === wId);
                        const workerName = worker ? getWorkerDisplayName(worker) : wId;

                        return (
                          <div key={wId} className="p-3 rounded-md border border-[#e3e8ee] bg-white space-y-2">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 font-medium text-[12.5px] text-[#1a1f36] border-b border-[#e3e8ee] pb-2">
                              <span>Task for: {workerName}</span>
                              <div className="flex items-center gap-2">
                                <label className="text-[11.5px] font-medium text-[#4f566b] shrink-0 flex items-center gap-1">
                                  <Calendar className="w-3.5 h-3.5 text-[#697386]" />
                                  <span>Completion Date:</span>
                                </label>
                                <input
                                  type="date"
                                  value={formWorkerCompletionDateMap[wId] || formDate}
                                  onChange={(e) =>
                                    setFormWorkerCompletionDateMap({
                                      ...formWorkerCompletionDateMap,
                                      [wId]: e.target.value,
                                    })
                                  }
                                  className="px-2 py-1 rounded bg-white border border-[#d8dee4] text-[12px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                                />
                              </div>
                            </div>

                            <textarea
                              rows={2}
                              placeholder={`Individual tasks for ${workerName}`}
                              value={formWorkerTasksMap[wId] !== undefined ? formWorkerTasksMap[wId] : formDescription}
                              onChange={(e) =>
                                setFormWorkerTasksMap({
                                  ...formWorkerTasksMap,
                                  [wId]: e.target.value,
                                })
                              }
                              className="w-full px-3 py-1.5 rounded bg-white border border-[#d8dee4] text-[12.5px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 border-t border-[#e3e8ee] pt-3">
                <div>
                  <label className="font-medium text-[12.5px] text-[#3c4257] block mb-1">Query Contact Person Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Contractor Admin / Site Engineer"
                    value={formContactName}
                    onChange={(e) => setFormContactName(e.target.value)}
                    className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                  />
                </div>

                <div>
                  <label className="font-medium text-[12.5px] text-[#3c4257] block mb-1">Query Contact Phone Number</label>
                  <select
                    value={formContactPhone}
                    onChange={(e) => {
                      const selectedVal = e.target.value;
                      setFormContactPhone(selectedVal);
                      const foundW = workers.find((w) => w.phone === selectedVal || w.id === selectedVal);
                      const foundS = supervisors.find((sup) => sup.phone === selectedVal || sup.id === selectedVal);
                      if (foundW) {
                        setFormContactName(getWorkerDisplayName(foundW));
                        if (foundW.phone) setFormContactPhone(foundW.phone);
                      } else if (foundS) {
                        setFormContactName(foundS.name);
                        if (foundS.phone) setFormContactPhone(foundS.phone);
                      }
                    }}
                    className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                  >
                    <option value="">-- Select from All Workers / Contacts --</option>
                    <optgroup label="Default Admin">
                      <option value="+919936364036">Contractor Admin (+919936364036)</option>
                    </optgroup>
                    <optgroup label="All Workers List">
                      {workers.map((w) => (
                        <option key={`contact_wrk_${w.id}`} value={w.phone || w.id}>
                          {getWorkerDisplayName(w)} ({w.phone || 'No phone'})
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Supervisors List">
                      {supervisors.map((sup) => (
                        <option key={`contact_sup_${sup.id}`} value={sup.phone || sup.id}>
                          {sup.name} ({sup.phone || 'No phone'})
                        </option>
                      ))}
                    </optgroup>
                  </select>
                  <input
                    type="text"
                    placeholder="Or type custom phone number..."
                    value={formContactPhone}
                    onChange={(e) => setFormContactPhone(e.target.value)}
                    className="w-full mt-1.5 px-3 py-1.5 rounded-md bg-white border border-[#d8dee4] text-[12.5px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-3 border-t border-[#e3e8ee]">
                <button
                  type="button"
                  onClick={() => {
                    setShowTaskModal(false);
                    resetForm();
                  }}
                  className="flex-1 py-2 rounded-md bg-white border border-[#d8dee4] text-[#3c4257] font-medium hover:bg-[#f7f9fc] transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-2 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white font-medium transition-colors"
                >
                  {submitting ? 'Saving Task...' : editingTask ? 'Update Task' : 'Create & Save Task'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Company WhatsApp Logo Modal */}
      {showLogoModal && (
        <div className="fixed inset-0 z-50 bg-[#1a1f36]/40 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-lg max-w-lg w-full p-6 space-y-5 shadow-[0_15px_35px_rgba(60,66,87,0.12),0_5px_15px_rgba(0,0,0,0.06)] border border-[#e3e8ee]">
            <div className="flex items-center justify-between border-b border-[#e3e8ee] pb-3">
              <div>
                <h2 className="text-base font-semibold text-[#1a1f36]">WhatsApp Template Header Logo</h2>
                <p className="text-[12px] text-[#697386]">Upload company logo for Meta WhatsApp template notifications</p>
              </div>
              <button onClick={() => setShowLogoModal(false)} className="p-1 hover:bg-[#f7f9fc] rounded-md text-[#697386]">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <label className="text-[12.5px] font-medium text-[#3c4257] block">Current Active Logo</label>
              {activeHeaderLogoUrl ? (
                <div className="p-3 rounded-md border border-[#e3e8ee] bg-[#f7f9fc] flex items-center gap-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={activeHeaderLogoUrl} alt="Company Header Logo" className="w-14 h-14 object-contain rounded bg-white border border-[#e3e8ee] p-1 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded mb-1">
                      <Check className="w-3 h-3 text-emerald-600" /> Active for Meta Templates
                    </span>
                    <p className="text-[11.5px] font-mono text-[#697386] truncate">{activeHeaderLogoUrl}</p>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-md border border-dashed border-[#cbd5e1] text-center text-[12.5px] text-[#697386]">
                  No custom logo uploaded yet. Default app icon is active.
                </div>
              )}
            </div>

            <div className="space-y-2">
              <label className="text-[12.5px] font-medium text-[#3c4257] block">Upload New Company Logo</label>
              <div className="flex items-center gap-2">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleLogoUpload}
                  disabled={uploadingLogo}
                  className="block w-full text-[12.5px] text-[#4f566b] file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border file:border-[#d8dee4] file:text-[12px] file:font-medium file:bg-white file:text-[#3c4257] hover:file:bg-[#f7f9fc] cursor-pointer"
                />
              </div>
              {uploadingLogo && (
                <div className="text-[12px] font-medium text-[#635bff] flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5" /> Uploading image &amp; generating public HTTPS link...
                </div>
              )}
            </div>

            {activeHeaderLogoUrl && (
              <div className="p-3.5 rounded-md bg-[#f7f9fc] border border-[#e3e8ee] space-y-2">
                <div className="flex items-center justify-between text-[12.5px] font-medium text-[#1a1f36]">
                  <span>Generated Public HTTPS Link</span>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(activeHeaderLogoUrl);
                      setCopiedLogoLink(true);
                      setTimeout(() => setCopiedLogoLink(false), 2000);
                    }}
                    className="px-2.5 py-1 rounded bg-white border border-[#d8dee4] hover:bg-[#edf1f7] text-[#3c4257] font-medium text-[11.5px] inline-flex items-center gap-1 transition-colors"
                  >
                    {copiedLogoLink ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedLogoLink ? 'Copied' : 'Copy Link'}</span>
                  </button>
                </div>
                <div className="p-2 rounded bg-white border border-[#e3e8ee] font-mono text-[11px] text-[#3c4257] break-all select-all">
                  {activeHeaderLogoUrl}
                </div>
                <p className="text-[11px] text-[#697386]">
                  This public HTTPS image link is automatically attached to Meta WhatsApp Cloud API Header for all task &amp; supervisor notifications.
                </p>
              </div>
            )}

            <div className="pt-2 border-t border-[#e3e8ee] flex justify-end">
              <button
                onClick={() => setShowLogoModal(false)}
                className="px-4 py-1.5 rounded-md bg-white border border-[#d8dee4] text-[#3c4257] font-medium text-[13px] hover:bg-[#f7f9fc] transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
