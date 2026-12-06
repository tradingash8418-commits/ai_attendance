'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { UserCheck, Plus, CheckCircle, XCircle, Phone, MessageSquare, Search, Pencil, Trash2, X, Mail } from 'lucide-react';
import { SupervisorsService } from '@/services/supervisors.service';
import type { Supervisor } from '@/types/supervisor';

export default function SupervisorsPage() {
  const [supervisors, setSupervisors] = useState<Supervisor[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Add Supervisor Form Modal
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [name, setName] = useState<string>('');
  const [phone, setPhone] = useState<string>('');
  const [whatsappNumber, setWhatsappNumber] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Edit Supervisor State
  const [editingSupervisor, setEditingSupervisor] = useState<Supervisor | null>(null);
  const [editName, setEditName] = useState<string>('');
  const [editPhone, setEditPhone] = useState<string>('');
  const [editWhatsappNumber, setEditWhatsappNumber] = useState<string>('');
  const [editEmail, setEditEmail] = useState<string>('');
  const [editActive, setEditActive] = useState<boolean>(true);
  const [editSubmitting, setEditSubmitting] = useState<boolean>(false);
  const [editErrorMsg, setEditErrorMsg] = useState<string | null>(null);

  const loadSupervisors = useCallback(async () => {
    setLoading(true);
    try {
      const data = await SupervisorsService.getSupervisors();
      setSupervisors(data);
    } catch (err) {
      console.error('Failed to load supervisors:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSupervisors();
  }, [loadSupervisors]);

  // Open Edit Modal
  const handleOpenEditModal = (s: Supervisor) => {
    setEditingSupervisor(s);
    setEditName(s.name || '');
    setEditWhatsappNumber(s.whatsappNumber || '');
    setEditPhone(s.phone || '');
    setEditEmail(s.email || '');
    setEditActive(s.active !== false);
    setEditErrorMsg(null);
  };

  // Create Supervisor Submit
  const handleCreateSupervisor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !whatsappNumber.trim()) {
      setErrorMsg('Name and WhatsApp number are required.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);

    try {
      await SupervisorsService.createSupervisor({
        name,
        phone,
        whatsappNumber,
        email,
      });
      setName('');
      setPhone('');
      setWhatsappNumber('');
      setEmail('');
      setShowAddModal(false);
      await loadSupervisors();
    } catch (err) {
      console.error('Error creating supervisor:', err);
      setErrorMsg('Failed to create supervisor.');
    } finally {
      setSubmitting(false);
    }
  };

  // Update Supervisor Submit
  const handleUpdateSupervisor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSupervisor) return;
    if (!editName.trim() || !editWhatsappNumber.trim()) {
      setEditErrorMsg('Name and WhatsApp number are required.');
      return;
    }

    setEditSubmitting(true);
    setEditErrorMsg(null);

    try {
      await SupervisorsService.updateSupervisor(editingSupervisor.id, {
        name: editName.trim(),
        whatsappNumber: editWhatsappNumber.trim(),
        phone: editPhone.trim(),
        email: editEmail.trim(),
        active: editActive,
      });
      setEditingSupervisor(null);
      await loadSupervisors();
    } catch (err) {
      console.error('Error updating supervisor:', err);
      setEditErrorMsg('Failed to update supervisor details.');
    } finally {
      setEditSubmitting(false);
    }
  };

  // Toggle Active Status
  const handleToggleActive = async (id: string, currentActive: boolean) => {
    try {
      await SupervisorsService.toggleSupervisorActive(id, !currentActive);
      await loadSupervisors();
    } catch (err) {
      console.error('Error toggling supervisor active status:', err);
    }
  };

  // Delete Supervisor
  const handleDeleteSupervisor = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to delete supervisor "${name}"?`)) return;
    try {
      await SupervisorsService.deleteSupervisor(id);
      await loadSupervisors();
    } catch (err) {
      console.error('Error deleting supervisor:', err);
      alert('Failed to delete supervisor.');
    }
  };

  const filteredSupervisors = supervisors.filter((s) => {
    const term = searchTerm.toLowerCase();
    return (
      s.name.toLowerCase().includes(term) ||
      (s.whatsappNumber && s.whatsappNumber.toLowerCase().includes(term)) ||
      (s.phone && s.phone.toLowerCase().includes(term))
    );
  });

  return (
        <div className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-8 space-y-6">
          {/* Top Header */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#e3e8ee] pb-4">
            <div>
              <h1 className="text-2xl font-semibold text-[#1a1f36] tracking-tight">Supervisors ({supervisors.length})</h1>
              <p className="text-[13px] text-[#4f566b] mt-0.5">Site contacts and WhatsApp attendance leads</p>
            </div>

            <button
              onClick={() => setShowAddModal(true)}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white font-medium text-[13px] transition-colors w-fit"
            >
              <Plus className="w-4 h-4" />
              <span>Add Supervisor</span>
            </button>
          </div>

          {/* Search Input */}
            <div className="relative max-w-sm">
              <Search className="w-4 h-4 text-[#8792a2] absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search by supervisor name or phone..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] placeholder-[#8792a2] text-[13px] focus:outline-none focus:border-[#635bff] focus:ring-2 focus:ring-[#635bff]/15"
              />
            </div>

            {/* Content Grid */}
            {loading ? (
                <div className="py-12 text-center text-[13px] text-[#697386]">
                  Loading site supervisors...
                </div>
                ) : filteredSupervisors.length === 0 ? (
                    <div className="bg-white border border-[#e3e8ee] rounded-lg p-12 text-center space-y-2">
                      <UserCheck className="w-8 h-8 text-[#8792a2] mx-auto" />
                      <p className="text-[14px] font-semibold text-[#1a1f36]">No supervisors found</p>
                      <p className="text-[13px] text-[#697386]">
                        Supervisors receive and send group selfie photos on WhatsApp for site attendance.
                      </p>
                    </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {filteredSupervisors.map((s) => (
                          <div
                            key={s.id}
                            className={`bg-white border rounded-lg p-5 transition-colors flex flex-col justify-between gap-4 ${s.active
                              ? 'border-[#e3e8ee] hover:border-[#cbd5e1]'
                              : 'border-[#e3e8ee] bg-[#f7f9fc] opacity-75'
                              }`}
                          >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <h3 className="text-[15px] font-semibold text-[#1a1f36] tracking-tight truncate">{s.name}</h3>
                    <div
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium ${
                          s.active
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-[#f7f9fc] text-[#697386] border border-[#e3e8ee]'
                        }`}
                    >
                      {s.active ? 'Active' : 'Inactive'}
                    </div>
                  </div>

                  {/* Card Action Controls (Edit & Delete) */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => handleOpenEditModal(s)}
                      className="p-1.5 rounded-md bg-white hover:bg-[#f7f9fc] text-[#4f566b] border border-[#d8dee4] transition-colors"
                      title="Edit Supervisor Details"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleToggleActive(s.id, s.active)}
                          className={`p-1.5 rounded-md border transition-colors ${s.active
                              ? 'text-emerald-700 border-emerald-200 bg-emerald-50 hover:bg-emerald-100'
                          : 'text-[#697386] border-[#d8dee4] bg-[#f7f9fc] hover:bg-[#edf1f7]'
                      }`}
                        title={s.active ? 'Deactivate Supervisor' : 'Activate Supervisor'}
                    >
                        {s.active ? <CheckCircle className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        onClick={() => handleDeleteSupervisor(s.id, s.name)}
                        className="p-1.5 rounded-md bg-white hover:bg-rose-50 text-[#697386] hover:text-rose-600 border border-[#d8dee4] transition-colors"
                        title="Delete Supervisor"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                </div>

                    <div className="space-y-1.5 text-[12.5px] border-t border-[#e3e8ee] pt-3">
                      <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded bg-[#f7f9fc] border border-[#e3e8ee] text-[#3c4257] font-medium w-full truncate">
                        <MessageSquare className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span className="truncate font-mono text-[12px]">WhatsApp: {s.whatsappNumber}</span>
                      </div>

                      {s.phone && s.phone !== s.whatsappNumber && (
                          <div className="flex items-center gap-2 text-[#4f566b] px-1 pt-0.5">
                            <Phone className="w-3.5 h-3.5 text-[#8792a2] shrink-0" />
                            <span className="font-mono text-[12px]">Alt: {s.phone}</span>
                          </div>
                  )}

                          {s.email && (
                              <div className="flex items-center gap-2 text-[#697386] px-1">
                                <Mail className="w-3.5 h-3.5 text-[#8792a2] shrink-0" />
                                <span className="truncate">{s.email}</span>
                              </div>
                  )}
                            </div>
              </div>

              {/* Bottom Quick Edit Trigger */}
                        <div className="pt-2.5 border-t border-[#e3e8ee] flex items-center justify-between">
                          <span className="text-[11.5px] text-[#697386]">Supervisor contact</span>
                          <button
                            onClick={() => handleOpenEditModal(s)}
                            className="text-[12.5px] font-medium text-[#635bff] hover:text-[#5469d4] flex items-center gap-1"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Edit details</span>
                          </button>
                        </div>
                      </div>
          ))}
                    </div>
      )}

                    {/* Add Supervisor Modal */}
                    {showAddModal && (
                              <div className="fixed inset-0 z-50 bg-[#1a1f36]/40 backdrop-blur-[2px] flex items-center justify-center p-4">
                                <div className="max-w-md w-full bg-white border border-[#e3e8ee] rounded-lg p-6 space-y-4 shadow-[0_15px_35px_rgba(60,66,87,0.12),0_5px_15px_rgba(0,0,0,0.06)] text-[#1a1f36]">
                                  <div className="flex items-center justify-between border-b border-[#e3e8ee] pb-3">
                                    <h2 className="text-base font-semibold text-[#1a1f36]">Register Site Supervisor</h2>
                                    <button onClick={() => setShowAddModal(false)} className="p-1 rounded-md text-[#697386] hover:text-[#1a1f36]">
                                      <X className="w-4 h-4" />
                                    </button>
                                  </div>

                                  {errorMsg && (
                                      <p className="text-[12.5px] p-2.5 rounded-md bg-rose-50 border border-rose-200 text-rose-700 font-medium">
                                        {errorMsg}
                                      </p>
            )}

                                        <form onSubmit={handleCreateSupervisor} className="space-y-3.5">
                                          <div>
                                              <label className="text-[12.5px] font-medium text-[#3c4257] block mb-1">
                                                Supervisor Full Name *
                                              </label>
                                              <input
                                                type="text"
                                                required
                                                placeholder="e.g. Ramesh Supervisor"
                                                value={name}
                                                onChange={(e) => setName(e.target.value)}
                                                className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                                              />
                                          </div>

                                          <div>
                                              <label className="text-[12.5px] font-medium text-[#3c4257] block mb-1">
                                                WhatsApp Number (For Bot Messages) *
                                              </label>
                                              <input
                                                type="text"
                                                required
                                                placeholder="e.g. +91 98765 43210"
                                                value={whatsappNumber}
                                                onChange={(e) => setWhatsappNumber(e.target.value)}
                                                className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                                              />
                                          </div>

                                          <div>
                                              <label className="text-[12.5px] font-medium text-[#3c4257] block mb-1">
                                                Alternate Phone (Optional)
                                              </label>
                                              <input
                                                type="text"
                                                placeholder="e.g. +91 91234 56789"
                                                value={phone}
                                                onChange={(e) => setPhone(e.target.value)}
                                                className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                                              />
                                          </div>

                                          <div>
                                              <label className="text-[12.5px] font-medium text-[#3c4257] block mb-1">
                                                Email Address (Optional)
                                              </label>
                                              <input
                                                type="email"
                                                placeholder="e.g. supervisor@company.com"
                                                value={email}
                                                onChange={(e) => setEmail(e.target.value)}
                                                className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                                              />
                                          </div>

                                            <div className="flex items-center gap-2 pt-3 border-t border-[#e3e8ee]">
                                              <button
                                                type="button"
                                                onClick={() => setShowAddModal(false)}
                                                className="flex-1 py-2 rounded-md bg-white hover:bg-[#f7f9fc] border border-[#d8dee4] text-[#3c4257] font-medium text-[13px] transition-colors"
                                              >
                                                Cancel
                                              </button>
                                              <button
                                                type="submit"
                                                disabled={submitting}
                                                className="flex-1 py-2 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white font-medium text-[13px] transition-colors"
                                              >
                                                {submitting ? 'Registering...' : 'Register Supervisor'}
                                              </button>
                                            </div>
                                        </form>
                                      </div>
                                    </div>
                                  )}

                                  {/* Edit Supervisor Modal */}
                                  {editingSupervisor && (
                                            <div className="fixed inset-0 z-50 bg-[#1a1f36]/40 backdrop-blur-[2px] flex items-center justify-center p-4">
                                              <div className="max-w-md w-full bg-white border border-[#e3e8ee] rounded-lg p-6 space-y-4 shadow-[0_15px_35px_rgba(60,66,87,0.12),0_5px_15px_rgba(0,0,0,0.06)] text-[#1a1f36]">
                                                <div className="flex items-center justify-between border-b border-[#e3e8ee] pb-3">
                                                  <h2 className="text-base font-semibold text-[#1a1f36] flex items-center gap-2">
                                                    <Pencil className="w-4 h-4 text-[#635bff]" />
                                                    <span>Edit Supervisor Details</span>
                                                  </h2>
                                                  <button
                                                    onClick={() => setEditingSupervisor(null)}
                                                    className="p-1 rounded-md text-[#697386] hover:text-[#1a1f36]"
                                                  >
                                                    <X className="w-4 h-4" />
                                                  </button>
                                                </div>

                                                {editErrorMsg && (
                                                    <p className="text-[12.5px] p-2.5 rounded-md bg-rose-50 border border-rose-200 text-rose-700 font-medium">
                                                      {editErrorMsg}
                                                    </p>
            )}

                                                      <form onSubmit={handleUpdateSupervisor} className="space-y-3.5">
                                                        <div>
                                                            <label className="text-[12.5px] font-medium text-[#3c4257] block mb-1">
                                                              Supervisor Full Name *
                                                            </label>
                                                            <input
                                                              type="text"
                                                              required
                                                              value={editName}
                                                              onChange={(e) => setEditName(e.target.value)}
                                                              className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                                                            />
                                                        </div>

                                                        <div>
                                                            <label className="text-[12.5px] font-medium text-[#3c4257] block mb-1">
                                                              WhatsApp Number *
                                                            </label>
                                                            <input
                                                              type="text"
                                                              required
                                                              value={editWhatsappNumber}
                                                              onChange={(e) => setEditWhatsappNumber(e.target.value)}
                                                              className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                                                            />
                                                        </div>

                                                        <div>
                                                            <label className="text-[12.5px] font-medium text-[#3c4257] block mb-1">
                                                              Alternate Phone Number
                                                            </label>
                                                            <input
                                                              type="text"
                                                              value={editPhone}
                                                              onChange={(e) => setEditPhone(e.target.value)}
                                                              className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                                                            />
                                                        </div>

                                                        <div>
                                                            <label className="text-[12.5px] font-medium text-[#3c4257] block mb-1">
                                                              Email Address
                                                            </label>
                                                            <input
                                                              type="email"
                                                              value={editEmail}
                                                              onChange={(e) => setEditEmail(e.target.value)}
                                                              className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                                                            />
                                                        </div>

                                                        {/* Active Toggle */}
                                                          <div className="flex items-center justify-between p-3 rounded-md bg-[#f7f9fc] border border-[#e3e8ee]">
                                                            <span className="text-[12.5px] font-medium text-[#3c4257]">Supervisor Active Status</span>
                                                            <button
                                                              type="button"
                                                              onClick={() => setEditActive(!editActive)}
                                                              className={`px-3 py-1 rounded-md text-[12px] font-medium border transition-colors ${editActive
                                                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                                : 'bg-white text-[#697386] border-[#d8dee4]'
                                                                }`}
                                                            >
                  {editActive ? 'Active' : 'Inactive'}
                </button>
              </div>

              <div className="flex items-center gap-2 pt-3 border-t border-[#e3e8ee]">
                <button
                  type="button"
                  onClick={() => setEditingSupervisor(null)}
                  className="flex-1 py-2 rounded-md bg-white hover:bg-[#f7f9fc] border border-[#d8dee4] text-[#3c4257] font-medium text-[13px] transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editSubmitting}
                  className="flex-1 py-2 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white font-medium text-[13px] transition-colors"
                >
                  {editSubmitting ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
