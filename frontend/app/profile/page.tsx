'use client';

import React, { useState, useEffect } from 'react';
import {
  User,
  Building2,
  Phone,
  MessageSquare,
  Mail,
  ShieldCheck,
  Key,
  Save,
  RefreshCw,
  HardHat,
  BadgeCheck,
  CheckCircle2,
  HelpCircle,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { UserProfileService, UserProfile } from '@/services/user-profile.service';
import { normalizeWhatsAppNumber } from '@/lib/formatters';

export default function ProfilePage() {
  const { user, userProfile: initialProfile, loading: authLoading } = useAuth();
  const [profile, setProfile] = useState<UserProfile | null>(initialProfile);
  const [loading, setLoading] = useState<boolean>(false);

  // Form edit states
  const [displayName, setDisplayName] = useState<string>('');
  const [organizationName, setOrganizationName] = useState<string>('');
  const [whatsappNumber, setWhatsappNumber] = useState<string>('');
  const [phone, setPhone] = useState<string>('');

  // UI Feedback States
  const [saving, setSaving] = useState<boolean>(false);
  const [successMessage, setSuccessMessage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');

  useEffect(() => {
    if (initialProfile) {
      setProfile(initialProfile);
      setDisplayName(initialProfile.displayName || '');
      setOrganizationName(initialProfile.organizationName || '');
      setWhatsappNumber(initialProfile.whatsappNumber || '');
      setPhone(initialProfile.phone || initialProfile.whatsappNumber || '');
    } else if (user) {
      setDisplayName(user.displayName || '');
    }
  }, [initialProfile, user]);

  const refreshProfile = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const latest = await UserProfileService.getUserProfile(user.uid);
      if (latest) {
        setProfile(latest);
        setDisplayName(latest.displayName || '');
        setOrganizationName(latest.organizationName || '');
        setWhatsappNumber(latest.whatsappNumber || '');
        setPhone(latest.phone || latest.whatsappNumber || '');
      }
    } catch (err) {
      console.error('Error refreshing profile:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    setSuccessMessage('');
    setErrorMessage('');

    try {
      const cleanWa = normalizeWhatsAppNumber(whatsappNumber);
      const cleanPhone = phone ? normalizeWhatsAppNumber(phone) : cleanWa;

      // 1. Update user profile fields in Firestore
      await UserProfileService.updateUserProfile(user.uid, {
        displayName: displayName.trim(),
        whatsappNumber: cleanWa,
        phone: cleanPhone,
      });

      // 2. Update organization name if modified
      if (profile?.organizationId && organizationName.trim()) {
        await UserProfileService.updateOrganizationName(profile.organizationId, organizationName.trim());
      }

      setSuccessMessage('Profile and organization details saved successfully! Primary supervisor record synced.');
      await refreshProfile();
    } catch (err: any) {
      console.error('Failed to update profile:', err);
      setErrorMessage(err?.message || 'Failed to update profile details.');
    } finally {
      setSaving(false);
    }
  };


  if (authLoading) {
    return (
        <div className="flex-1 max-w-5xl w-full mx-auto px-4 py-16 text-center text-[#697386] text-[13px]">
          <RefreshCw className="w-5 h-5 text-[#635bff] animate-spin mx-auto mb-2" />
          Loading registered contractor profile...
        </div>
        );
  }

        const initials = displayName
        ? displayName.slice(0, 2).toUpperCase()
        : user?.email
        ? user.email.slice(0, 2).toUpperCase()
        : 'CA';

        return (
          <div className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-8 py-8 space-y-6">
            {/* 1. Page Header */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#e3e8ee] pb-4">
                <div>
                    <h1 className="text-2xl font-semibold text-[#1a1f36] tracking-tight">Contractor Profile &amp; Settings</h1>
                    <p className="text-[13px] text-[#4f566b] mt-0.5">
                      Manage your registered contractor profile, business details, WhatsApp integration number, and tenant credentials.
                    </p>
                </div>

                <button
                  onClick={refreshProfile}
                  disabled={loading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white border border-[#d8dee4] text-[12.5px] font-medium text-[#3c4257] hover:bg-[#f7f9fc] shadow-[0_1px_1px_rgba(0,0,0,0.03)] transition-colors self-start sm:self-auto"
                >
                  <RefreshCw className={`w-3.5 h-3.5 text-[#697386] ${loading ? 'animate-spin' : ''}`} />
                  <span>Refresh Data</span>
                </button>
              </div>

              {/* Alert Banners */}
              {successMessage && (
                  <div className="p-3.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-[13px] font-medium flex items-center gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                    <span>{successMessage}</span>
                  </div>
      )}

                  {errorMessage && (
                      <div className="p-3.5 rounded-md bg-rose-50 border border-rose-200 text-rose-800 text-[13px] font-medium flex items-center gap-2.5">
                        <ShieldCheck className="w-4 h-4 text-rose-600 flex-shrink-0" />
                        <span>{errorMessage}</span>
                      </div>
      )}

                              {/* 2. Profile Summary Strip */}
                              <div className="border border-[#e3e8ee] rounded-lg bg-[#f7f9fc] p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                                <div className="flex items-center gap-4">
                                  <div className="w-12 h-12 rounded-full bg-[#635bff] flex items-center justify-center text-base font-semibold text-white shrink-0">
                                    {initials}
                                  </div>
                                  <div className="space-y-0.5">
                                    <div className="flex items-center gap-2">
                                      <h2 className="text-base font-semibold text-[#1a1f36]">
                                        {displayName || 'Contractor Admin'}
                                      </h2>
                                      <BadgeCheck className="w-4 h-4 text-[#635bff]" />
                                    </div>
                                    <p className="text-[13px] text-[#4f566b] flex items-center gap-1.5">
                                      <Building2 className="w-3.5 h-3.5 text-[#697386]" />
                                      <span>{organizationName || profile?.organizationName || "Contractor's Infra"}</span>
                                    </p>
                                  </div>
                                </div>
                                <div className="flex items-center gap-2">
                                  <span className="px-2 py-0.5 rounded bg-white border border-[#e3e8ee] text-[11.5px] font-medium text-[#3c4257] capitalize">
                                    Role: {profile?.role || 'admin'}
                                  </span>
                                  <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[11.5px] font-medium text-emerald-700">
                                    Free Trial
                                  </span>
                                </div>
                              </div>

                              {/* 3. Detailed Profile Form & Tenant Information */}
                                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                                  {/* Left Column (2 Cols): Editable Personal & Business Form */}
                                          <div className="lg:col-span-2">
                                            <form onSubmit={handleSaveProfile} className="border border-[#e3e8ee] rounded-lg bg-white p-6 space-y-5">
                                              <div className="border-b border-[#e3e8ee] pb-3.5">
                                                <h3 className="text-[15px] font-semibold text-[#1a1f36]">
                                                  Registered Personal &amp; Business Details
                                                </h3>
                                                  <p className="text-[12.5px] text-[#697386] mt-0.5">
                                                    Update your registered contractor name, organization title, and WhatsApp numbers.
                                                  </p>
                                              </div>

                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                                  {/* Contractor Name */}
                                                    <div className="space-y-1">
                                                      <label className="block text-[12.5px] font-medium text-[#3c4257]">Contractor Name (Full Name)</label>
                                                      <div className="relative">
                                                        <User className="w-4 h-4 text-[#8792a2] absolute left-3 top-2.5" />
                                                        <input
                                                          type="text"
                                                          value={displayName}
                                                          onChange={(e) => setDisplayName(e.target.value)}
                                                          required
                                                          placeholder="e.g. Ramesh Sharma"
                                                          className="w-full pl-9 pr-3 py-2 rounded-md border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff] focus:ring-2 focus:ring-[#635bff]/15"
                                                        />
                                                      </div>
                                                    </div>

                                                    {/* Organization / Company Name */}
                                                      <div className="space-y-1">
                                                        <label className="block text-[12.5px] font-medium text-[#3c4257]">Company / Organization Name</label>
                                                        <div className="relative">
                                                          <Building2 className="w-4 h-4 text-[#8792a2] absolute left-3 top-2.5" />
                                                          <input
                                                            type="text"
                                                            value={organizationName}
                                                            onChange={(e) => setOrganizationName(e.target.value)}
                                                            required
                                                            placeholder="e.g. Sharma Constructions & Infra"
                                                            className="w-full pl-9 pr-3 py-2 rounded-md border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff] focus:ring-2 focus:ring-[#635bff]/15"
                                                          />
                                                        </div>
                                                      </div>

                                                      {/* Registered WhatsApp Number */}
                                                          <div className="space-y-1">
                                                            <label className="block text-[12.5px] font-medium text-[#3c4257]">
                                                              Registered WhatsApp Mobile Number
                                                            </label>
                                                            <div className="relative">
                                                              <MessageSquare className="w-4 h-4 text-[#8792a2] absolute left-3 top-2.5" />
                                                              <input
                                                                type="text"
                                                                value={whatsappNumber}
                                                                onChange={(e) => setWhatsappNumber(e.target.value)}
                                                                placeholder="e.g. +919876543210"
                                                                className="w-full pl-9 pr-3 py-2 rounded-md border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff] focus:ring-2 focus:ring-[#635bff]/15"
                                                              />
                                                            </div>
                                                              <p className="text-[11.5px] text-[#697386] flex items-center gap-1 pt-0.5">
                                                                <HelpCircle className="w-3 h-3 text-[#8792a2] shrink-0" />
                                                                <span>Used for 1-Tap QR check-in reports &amp; OCR receipts.</span>
                                                              </p>
                                                          </div>

                                                          {/* Registered Phone Number */}
                                                            <div className="space-y-1">
                                                              <label className="block text-[12.5px] font-medium text-[#3c4257]">Primary Contact Phone</label>
                                                              <div className="relative">
                                                                <Phone className="w-4 h-4 text-[#8792a2] absolute left-3 top-2.5" />
                                                                <input
                                                                  type="text"
                                                                  value={phone}
                                                                  onChange={(e) => setPhone(e.target.value)}
                                                                  placeholder="e.g. +919876543210"
                                                                  className="w-full pl-9 pr-3 py-2 rounded-md border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff] focus:ring-2 focus:ring-[#635bff]/15"
                                                                />
                                                              </div>
                                                            </div>
                                                          </div>

                                                          {/* Email Address (Read Only) */}
                                                            <div className="space-y-1">
                                                              <label className="block text-[12.5px] font-medium text-[#3c4257]">Registered Email Address (Auth Login)</label>
                                                              <div className="relative">
                                                                <Mail className="w-4 h-4 text-[#8792a2] absolute left-3 top-2.5" />
                                                                <input
                                                                  type="email"
                                                                  value={user?.email || profile?.email || ''}
                                                                  disabled
                                                                  className="w-full pl-9 pr-3 py-2 rounded-md border border-[#e3e8ee] bg-[#f7f9fc] text-[13px] text-[#697386] cursor-not-allowed"
                                                                />
                                                              </div>
                                                            </div>

                                                            {/* Submit Save Button */}
                                                              <div className="pt-3 border-t border-[#e3e8ee] flex justify-end">
                                                                <button
                                                                  type="submit"
                                                                  disabled={saving}
                                                                  className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white font-medium text-[13px] transition-colors disabled:opacity-50"
                                                                >
                                                                  <Save className="w-4 h-4" />
                                                                  <span>{saving ? 'Saving Changes...' : 'Save Profile Details'}</span>
                                                                </button>
                                                              </div>
                                                            </form>
                                                          </div>

                                                          {/* Right Column (1 Col): Organization & Tenant Technical Credentials */}
                                                          <div className="space-y-6">
                                                                <div className="border border-[#e3e8ee] rounded-lg bg-white p-5 space-y-4">
                                                                  <h3 className="text-[14px] font-semibold text-[#1a1f36] border-b border-[#e3e8ee] pb-3 flex items-center gap-2">
                                                                    <Key className="w-4 h-4 text-[#697386]" />
                                                                    <span>Tenant Credentials</span>
                                                                  </h3>

                                                                  {/* Primary Supervisor Mapping Status */}
                                                                      <div className="p-3.5 rounded-md bg-[#f7f9fc] border border-[#e3e8ee] space-y-1.5">
                                                                        <div className="flex items-center gap-2 text-[13px] font-medium text-[#1a1f36]">
                                                                          <HardHat className="w-4 h-4 text-[#635bff]" />
                                                                          <span>Primary Supervisor Synced</span>
                                                                        </div>
                                                                          <p className="text-[12px] text-[#4f566b] leading-relaxed">
                                                                            Your registered WhatsApp number (<span className="font-medium text-[#1a1f36]">{whatsappNumber || 'Not set'}</span>) is auto-provisioned as the primary supervisor for {organizationName || 'your Infra'}.
                                                                          </p>
                                                                      </div>
                                                                    </div>
                                                                  </div>
                                                                </div>
                                                            </div>
                                                            );
}
