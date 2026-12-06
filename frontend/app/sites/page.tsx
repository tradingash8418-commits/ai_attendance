'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  Building2,
  Plus,
  Users,
  UserCheck,
  Calendar,
  CheckCircle,
  XCircle,
  MapPin,
  QrCode,
  Printer,
  Crosshair,
  ExternalLink,
  Search,
  TrendingUp,
} from 'lucide-react';
import SiteBudgetAnalysis from '@/components/SiteBudgetAnalysis';
import { SitesService } from '@/services/sites.service';
import { SupervisorsService } from '@/services/supervisors.service';
import { WorkersService } from '@/services/workers.service';
import { SiteAssignmentsService } from '@/services/siteAssignments.service';
import { QRCodeDisplay } from '@/components/QRCodeDisplay';
import { getWorkerDisplayName } from '@/lib/formatters';
import type { Site, SiteAssignment } from '@/types/site';
import type { Supervisor } from '@/types/supervisor';
import type { Worker } from '@/types/worker';

export default function SitesPage() {
  const [sites, setSites] = useState<Site[]>([]);
  const [supervisors, setSupervisors] = useState<Supervisor[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [assignments, setAssignments] = useState<SiteAssignment[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [viewMode, setViewMode] = useState<'directory' | 'budget'>('directory');

  // Add Site Modal
  const [showAddSiteModal, setShowAddSiteModal] = useState<boolean>(false);
  const [siteName, setSiteName] = useState<string>('');
  const [siteAddress, setSiteAddress] = useState<string>('');
  const [selectedSupervisorId, setSelectedSupervisorId] = useState<string>('');
  const [submittingSite, setSubmittingSite] = useState<boolean>(false);

  // Assign Worker Modal
  const [selectedSiteForAssign, setSelectedSiteForAssign] = useState<Site | null>(null);
  const [assignWorkerId, setAssignWorkerId] = useState<string>('');
  const [submittingAssign, setSubmittingAssign] = useState<boolean>(false);

  // Set Location Modal
  const [selectedSiteForLocation, setSelectedSiteForLocation] = useState<Site | null>(null);
  const [locationLat, setLocationLat] = useState<string>('');
  const [locationLon, setLocationLon] = useState<string>('');
  const [locationRadius, setLocationRadius] = useState<number>(150);
  const [fetchingGps, setFetchingGps] = useState<boolean>(false);
  const [submittingLocation, setSubmittingLocation] = useState<boolean>(false);
  const [locationStatusNotice, setLocationStatusNotice] = useState<string | null>(null);

  // View QR Poster Modal
  const [selectedSiteForQR, setSelectedSiteForQR] = useState<Site | null>(null);
  const [qrCheckInUrl, setQrCheckInUrl] = useState<string>('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [sitesData, supsData, workersData, assignData] = await Promise.all([
        SitesService.getSites(),
        SupervisorsService.getSupervisors(),
        WorkersService.getWorkers(),
        SiteAssignmentsService.getSiteAssignments(),
      ]);
      setSites(sitesData);
      setSupervisors(supsData);
      setWorkers(workersData);
      setAssignments(assignData);
    } catch (err) {
      console.error('Failed to load sites data:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateSite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!siteName.trim()) return;
    setSubmittingSite(true);
    try {
      await SitesService.createSite({
        name: siteName,
        address: siteAddress,
        supervisorId: selectedSupervisorId,
      });
      setSiteName('');
      setSiteAddress('');
      setSelectedSupervisorId('');
      setShowAddSiteModal(false);
      await loadData();
    } catch (err) {
      console.error('Error creating site:', err);
    } finally {
      setSubmittingSite(false);
    }
  };

  const handleAssignWorker = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSiteForAssign || !assignWorkerId) return;
    setSubmittingAssign(true);
    try {
      await SiteAssignmentsService.assignWorkerToSite(assignWorkerId, selectedSiteForAssign.id);
      setSelectedSiteForAssign(null);
      setAssignWorkerId('');
      await loadData();
    } catch (err) {
      console.error('Error assigning worker:', err);
    } finally {
      setSubmittingAssign(false);
    }
  };

  const handleToggleSiteActive = async (siteId: string, currentActive: boolean) => {
    try {
      await SitesService.toggleSiteActive(siteId, !currentActive);
      await loadData();
    } catch (err) {
      console.error('Error toggling site status:', err);
    }
  };

  // Open Location Modal
  const handleOpenLocationModal = (site: Site) => {
    setSelectedSiteForLocation(site);
    setLocationLat(site.latitude !== undefined && site.latitude !== null ? site.latitude.toString() : '');
    setLocationLon(site.longitude !== undefined && site.longitude !== null ? site.longitude.toString() : '');
    setLocationRadius(site.radiusMeters || 150);
    setLocationStatusNotice(null);
  };

  // Capture Browser Current GPS Location
  const handleCaptureCurrentGPS = () => {
    if (!navigator.geolocation) {
      setLocationStatusNotice('❌ Geolocation is not supported by your browser.');
      return;
    }
    setFetchingGps(true);
    setLocationStatusNotice(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocationLat(pos.coords.latitude.toFixed(6));
        setLocationLon(pos.coords.longitude.toFixed(6));
        setFetchingGps(false);
        setLocationStatusNotice(`✅ Acquired GPS location (Accuracy: ~${Math.round(pos.coords.accuracy)}m)`);
      },
      (err) => {
        setFetchingGps(false);
        setLocationStatusNotice(`❌ GPS Error: ${err.message}`);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  // Save Location
  const handleSaveLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSiteForLocation) return;
    const lat = parseFloat(locationLat);
    const lon = parseFloat(locationLon);
    if (isNaN(lat) || isNaN(lon)) {
      setLocationStatusNotice('❌ Please enter valid numerical latitude and longitude.');
      return;
    }

    setSubmittingLocation(true);
    try {
      await SitesService.updateSite(selectedSiteForLocation.id, {
        latitude: lat,
        longitude: lon,
        radiusMeters: locationRadius > 0 ? locationRadius : 150,
      });
      setSelectedSiteForLocation(null);
      await loadData();
    } catch (err: any) {
      console.error('Error saving site location:', err);
      setLocationStatusNotice(`❌ Failed to save: ${err?.message || 'Server error'}`);
    } finally {
      setSubmittingLocation(false);
    }
  };

  // Open QR Code Modal
  const handleOpenQRModal = async (site: Site) => {
    setSelectedSiteForQR(site);
    try {
      const token = await SitesService.ensureSiteCheckInToken(site.id);
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      setQrCheckInUrl(`${origin}/checkin/${token}`);
    } catch (err) {
      console.error('Failed to generate site check-in QR:', err);
    }
  };

  const filteredSites = sites.filter((s) => {
    const term = searchTerm.toLowerCase();
    return (
      s.name.toLowerCase().includes(term) ||
      (s.address && s.address.toLowerCase().includes(term))
    );
  });

  return (
        <div className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-8 space-y-6">
          {/* Top Header */}
          <div className="flex items-center justify-between border-b border-[#e3e8ee] pb-4">
            <div>
              <h1 className="text-2xl font-semibold text-[#1a1f36] tracking-tight">Sites ({sites.length})</h1>
              <p className="text-[13px] text-[#4f566b] mt-0.5">Manage construction locations, QR check-ins, and budgets</p>
            </div>

            <button
              onClick={() => setShowAddSiteModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white font-medium text-[13px] transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Add Site</span>
            </button>
          </div>

          {/* View Switcher: Sites Directory vs Site Budget & Cash P&L */}
            <div className="flex items-center gap-6 border-b border-[#e3e8ee]">
              <button
                onClick={() => setViewMode('directory')}
                className={`flex items-center gap-2 pb-2.5 text-[13px] font-medium border-b-2 transition-colors ${viewMode === 'directory'
                  ? 'border-[#635bff] text-[#635bff]'
                  : 'border-transparent text-[#4f566b] hover:text-[#1a1f36]'
                  }`}
              >
          <Building2 className="w-4 h-4" />
          <span>Sites Directory ({sites.length})</span>
        </button>

        <button
          onClick={() => setViewMode('budget')}
          className = {`flex items-center gap-2 pb-2.5 text-[13px] font-medium border-b-2 transition-colors ${viewMode === 'budget'
                      ? 'border-[#635bff] text-[#635bff]'
                      : 'border-transparent text-[#4f566b] hover:text-[#1a1f36]'
                  }`}
              >
                <TrendingUp className="w-4 h-4" />
                <span>Site Budget &amp; Cash P&amp;L</span>
              </button>
            </div>

            {viewMode === 'budget' ? (
              <SiteBudgetAnalysis />
            ) : (
        <>
                {/* Search Input */}
                  <div className="relative max-w-sm">
                    <Search className="w-4 h-4 text-[#8792a2] absolute left-3 top-2.5" />
                    <input
                      type="text"
                      placeholder="Search by project name or location..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="w-full pl-9 pr-3 py-1.5 rounded-md bg-white border border-[#d8dee4] text-[#1a1f36] placeholder-[#8792a2] text-[13px] focus:outline-none focus:border-[#635bff] focus:ring-2 focus:ring-[#635bff]/15"
                    />
                  </div>

                  {/* Content Grid */}
                  {loading ? (
                      <div className="py-12 text-center text-[13px] text-[#697386]">
                        Loading construction sites...
                      </div>
                      ) : filteredSites.length === 0 ? (
                          <div className="bg-white border border-[#e3e8ee] rounded-lg p-12 text-center space-y-2">
                            <Building2 className="w-8 h-8 text-[#8792a2] mx-auto" />
                            <p className="text-[14px] font-semibold text-[#1a1f36]">No construction sites found</p>
                            <p className="text-[13px] text-[#697386]">
                              Click &quot;Add Site&quot; to register your active project locations.
                            </p>
                          </div>
                          ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                              {filteredSites.map((site) => {
                                const supervisor = supervisors.find((s) => s.id === site.supervisorId);
                                const siteWorkerAssignments = assignments.filter((a) => a.siteId === site.id && a.active);
                                const hasLocation =
                                  site.latitude !== undefined &&
                                  site.latitude !== null &&
                                  site.longitude !== undefined &&
                                  site.longitude !== null;

                                return (
                                  <div
                                    key={site.id}
                                    className={`bg-white border rounded-lg p-5 transition-colors flex flex-col justify-between gap-4 ${site.active
                                      ? 'border-[#e3e8ee] hover:border-[#cbd5e1]'
                                      : 'border-[#e3e8ee] bg-[#f7f9fc] opacity-75'
                                      }`}
                                  >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-[15px] font-semibold text-[#1a1f36] tracking-tight truncate">
                        {site.name}
                      </h3>
                      {site.address ? (
                        <p className="text-[12.5px] text-[#697386] mt-0.5 truncate">{site.address}</p>
                      ) : (
                        <p className="text-[12.5px] text-[#8792a2] mt-0.5">No address specified</p>
                      )}
                    </div>
                    <button
                      onClick={() => handleToggleSiteActive(site.id, site.active)}
                                  className = {`p-1.5 rounded-md border transition-colors shrink-0 ${site.active
                                      ? 'text-emerald-700 border-emerald-200 bg-emerald-50'
                          : 'text-[#697386] border-[#e3e8ee] bg-[#f7f9fc]'
                      }`}
                              title={site.active ? 'Active Site' : 'Inactive Site'}
                    >
                              {site.active ? <CheckCircle className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                            </button>
                          </div>

                          {/* Geofence Location Status Badge */}
                            <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[#e3e8ee]">
                              <div
                                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium ${hasLocation
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-amber-50 text-amber-800'
                                  }`}
                              >
                      <MapPin className="w-3 h-3 shrink-0" />
                      <span>
                        {hasLocation
                              ? `GPS Set · ${site.radiusMeters || 150}m`
                          : 'Location Not Set'}
                            </span>
                          </div>

                          <button
                            onClick={() => handleOpenLocationModal(site)}
                            className="text-[12px] font-medium text-[#635bff] hover:text-[#5469d4]"
                          >
                            {hasLocation ? 'Update Location' : 'Set Location'}
                          </button>
                      </div>

                          <div className="flex flex-wrap gap-2 text-[12px]">
                            <div className="px-2 py-1 rounded bg-[#f7f9fc] border border-[#e3e8ee] text-[#3c4257] flex items-center gap-1.5">
                              <UserCheck className="w-3.5 h-3.5 text-[#697386] shrink-0" />
                              <span className="truncate max-w-[140px]">
                                {supervisor ? supervisor.name : 'No Supervisor'}
                              </span>
                            </div>

                              <div className="px-2 py-1 rounded bg-[#f7f9fc] border border-[#e3e8ee] text-[#3c4257] flex items-center gap-1.5 tabular-nums">
                                <Users className="w-3.5 h-3.5 text-[#697386] shrink-0" />
                                <span>{siteWorkerAssignments.length} Worker(s)</span>
                              </div>
                            </div>
                          </div>

                            {/* Site Actions */}
                            <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[#e3e8ee] text-[12px] font-medium">
                              <button
                                onClick={() => handleOpenQRModal(site)}
                                className="inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md bg-white hover:bg-[#f7f9fc] text-[#3c4257] border border-[#d8dee4] transition-colors"
                              >
                                <QrCode className="w-3.5 h-3.5 text-[#697386] shrink-0" />
                                <span>View QR</span>
                              </button>

                              <button
                                onClick={() => setSelectedSiteForAssign(site)}
                                className="inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md bg-white hover:bg-[#f7f9fc] text-[#3c4257] border border-[#d8dee4] transition-colors"
                              >
                                <Plus className="w-3.5 h-3.5 text-[#697386] shrink-0" />
                                <span>Assign</span>
                              </button>

                              <Link
                                href={`/sites/${site.id}/attendance`}
                                className="inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md bg-white hover:bg-[#f7f9fc] text-[#635bff] border border-[#d8dee4] transition-colors"
                              >
                                <Calendar className="w-3.5 h-3.5 shrink-0" />
                                <span>Logs</span>
                              </Link>
                            </div>
                          </div>
                          );
          })}
                        </div>
      )}
                      </>
      )}

                      {/* Set Location Modal */}
                      {selectedSiteForLocation && (
                                <div className="fixed inset-0 z-50 bg-[#1a1f36]/40 backdrop-blur-[2px] flex items-center justify-center p-4">
                                  <div className="max-w-md w-full bg-white border border-[#e3e8ee] rounded-lg p-6 space-y-4 shadow-[0_15px_35px_rgba(60,66,87,0.12),0_5px_15px_rgba(0,0,0,0.06)] text-[#1a1f36]">
                                    <div className="flex items-center justify-between border-b border-[#e3e8ee] pb-3">
                                      <div className="flex items-center gap-2 text-[#1a1f36] font-semibold text-[15px]">
                                        <MapPin className="w-4 h-4 text-[#635bff]" />
                                        <span>Set Geofence Coordinates</span>
                                      </div>
                                      <button
                                        onClick={() => setSelectedSiteForLocation(null)}
                                        className="text-[12.5px] text-[#697386] hover:text-[#1a1f36] font-medium"
                                      >
                                        Close
                                      </button>
                                    </div>

                                    <div>
                                        <h2 className="text-[15px] font-semibold text-[#1a1f36]">{selectedSiteForLocation.name}</h2>
                                        <p className="text-[12.5px] text-[#697386]">
                                          Workers scanning the QR must be physically within this site boundary.
                                        </p>
                                    </div>

                                    <button
                                      type="button"
                                      onClick={handleCaptureCurrentGPS}
                                      disabled={fetchingGps}
                                      className="w-full py-2 px-3 rounded-md bg-[#f7f9fc] hover:bg-[#edf1f7] border border-[#d8dee4] text-[#3c4257] font-medium text-[13px] flex items-center justify-center gap-2 transition-colors"
                                    >
                                      <Crosshair className={`w-4 h-4 text-[#635bff] ${fetchingGps ? 'animate-spin' : ''}`} />
                                      <span>{fetchingGps ? 'Acquiring GPS Signal...' : 'Use My Current GPS Location'}</span>
                                    </button>

                                    {locationStatusNotice && (
                                        <div className="text-[12px] p-2.5 rounded-md bg-[#f7f9fc] border border-[#e3e8ee] text-[#3c4257]">
                                          {locationStatusNotice}
                                        </div>
            )}

                                          <form onSubmit={handleSaveLocation} className="space-y-3 pt-2 border-t border-[#e3e8ee]">
                                            <div className="grid grid-cols-2 gap-3">
                                              <div>
                                                  <label className="text-[12.5px] font-medium text-[#3c4257] block mb-1">
                                                    Latitude *
                                                  </label>
                                                  <input
                                                    type="number"
                                                    step="any"
                                                    required
                                                    placeholder="e.g. 19.0596"
                                                    value={locationLat}
                                                    onChange={(e) => setLocationLat(e.target.value)}
                                                    className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[13px] font-mono text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                                                  />
                                              </div>
                                              <div>
                                                  <label className="text-[12.5px] font-medium text-[#3c4257] block mb-1">
                                                    Longitude *
                                                  </label>
                                                  <input
                                                    type="number"
                                                    step="any"
                                                    required
                                                    placeholder="e.g. 72.8295"
                                                    value={locationLon}
                                                    onChange={(e) => setLocationLon(e.target.value)}
                                                    className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[13px] font-mono text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                                                  />
                                              </div>
                                            </div>

                                            <div>
                                                <label className="text-[12.5px] font-medium text-[#3c4257] block mb-1">
                                                  Allowed Geofence Radius (meters) *
                                                </label>
                                                <div className="flex items-center gap-2">
                                                  <input
                                                    type="number"
                                                    min="20"
                                                    max="2000"
                                                    required
                                                    value={locationRadius}
                                                    onChange={(e) => setLocationRadius(parseInt(e.target.value, 10) || 150)}
                                                    className="flex-1 px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[13px] font-mono text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                                                  />
                                                  <span className="text-[12.5px] text-[#697386]">meters</span>
                                                </div>
                                                  <p className="text-[11.5px] text-[#697386] mt-1">
                                                    Standard construction gate radius is 150m. Larger sites can be 250m+.
                                                  </p>
                                                </div>

                                                  <div className="flex items-center gap-2 pt-3 border-t border-[#e3e8ee]">
                                                    <button
                                                      type="button"
                                                      onClick={() => setSelectedSiteForLocation(null)}
                                                      className="flex-1 py-2 rounded-md bg-white hover:bg-[#f7f9fc] border border-[#d8dee4] text-[#3c4257] font-medium text-[13px] transition-colors"
                                                    >
                                                      Cancel
                                                    </button>
                                                    <button
                                                      type="submit"
                                                      disabled={submittingLocation}
                                                      className="flex-1 py-2 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white font-medium text-[13px] transition-colors"
                                                    >
                                                      {submittingLocation ? 'Saving...' : 'Save Geofence'}
                                                    </button>
                                                  </div>
                                                </form>
                                            </div>
                                          </div>
      )}

                                          {/* View QR Code & Printable Poster Modal */}
                                          {selectedSiteForQR && (
                                                <div className="fixed inset-0 z-50 bg-[#1a1f36]/40 backdrop-blur-[2px] flex items-center justify-center p-4 print:p-0 print:bg-white">
                                                  <div className="max-w-md w-full bg-white border border-[#e3e8ee] rounded-lg p-6 space-y-5 shadow-[0_15px_35px_rgba(60,66,87,0.12),0_5px_15px_rgba(0,0,0,0.06)] print:border-none print:shadow-none print:p-0 text-[#1a1f36]">
                                                    {/* Modal Header */}
                                                        <div className="flex items-center justify-between border-b border-[#e3e8ee] pb-3 print:hidden">
                                                          <div className="inline-flex items-center gap-1.5 text-[#1a1f36] text-[14px] font-semibold">
                                                            <QrCode className="w-4 h-4 text-[#635bff]" />
                                                            <span>Site Attendance QR Poster</span>
                                                          </div>
                                                          <button
                                                            onClick={() => setSelectedSiteForQR(null)}
                                                            className="text-[12.5px] text-[#697386] hover:text-[#1a1f36] font-medium"
                                                          >
                                                            Close
                                                          </button>
                                                        </div>

                                                        {/* Printable Poster Card */}
                                                          <div className="bg-white text-[#1a1f36] rounded-lg p-6 text-center space-y-4 border border-[#e3e8ee] print:border-none print:p-0">
                                                            <div className="space-y-1">
                                                                <span className="text-[11px] font-medium uppercase tracking-wider text-[#635bff]">
                                                                  Contractor AI · Gate Check-In
                                                                </span>
                                                                  <h2 className="text-xl font-semibold text-[#1a1f36] tracking-tight">
                                                                    {selectedSiteForQR.name}
                                                                  </h2>
                                                                  {selectedSiteForQR.address && (
                  <p className="text-[12.5px] text-[#4f566b]">{selectedSiteForQR.address}</p>
                                                                  )}
                                                                </div>

                                                                {/* QR Code */}
                                                                <div className="py-2">
                                                                  {qrCheckInUrl ? (
                                                                    <QRCodeDisplay value={qrCheckInUrl} size={220} className="mx-auto" />
                                                                  ) : (
                                                                      <div className="w-48 h-48 mx-auto flex items-center justify-center text-[12.5px] text-[#697386]">
                                                                        Generating QR...
                                                                      </div>
                )}
                                                                    </div>

              {/* Simple Bilingual Instructions for Workers */}
                                                                      <div className="bg-[#f7f9fc] border border-[#e3e8ee] rounded-md p-3.5 text-left space-y-1.5 text-[12px] text-[#3c4257]">
                                                                        <p className="font-semibold text-[#1a1f36] text-[11.5px] uppercase tracking-wider text-center">
                                                                          Attendance Kaise Lagayein:
                                                                        </p>
                                                                          <div className="space-y-1 text-[12px] text-[#4f566b]">
                                                                            <p>1. Apne mobile camera ya WhatsApp se is QR ko scan karein.</p>
                                                                            <p>2. Browser me <strong>Allow Location</strong> par tap karein.</p>
                                                                            <p>3. WhatsApp open hoga → Apni <strong>Live Selfie</strong> bhejein.</p>
                                                                          </div>
                                                                        </div>

                                                                          <div className="text-[10px] text-[#8792a2] uppercase tracking-wider">
                                                                            Geofence Protected · SFace AI Face Recognition
                                                                          </div>
                                                                        </div>

                                                                        {/* Action Buttons */}
                                                                          <div className="flex items-center gap-2 print:hidden">
                                                                            <button
                                                                              type="button"
                                                                              onClick={() => window.print()}
                                                                              className="flex-1 py-2 px-4 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white font-medium text-[13px] flex items-center justify-center gap-2 transition-colors"
                                                                            >
                                                                              <Printer className="w-4 h-4" />
                                                                              <span>Print Poster (A4)</span>
                                                                            </button>

                                                                            {qrCheckInUrl && (
                                                                              <a
                                                                                href={qrCheckInUrl}
                                                                                target="_blank"
                                                                                rel="noopener noreferrer"
                                                                                className="py-2 px-3.5 rounded-md bg-white hover:bg-[#f7f9fc] border border-[#d8dee4] text-[#3c4257] font-medium text-[13px] flex items-center justify-center gap-1.5 transition-colors"
                                                                              >
                                                                                <ExternalLink className="w-4 h-4 text-[#697386]" />
                                                                                <span>Test Link</span>
                                                                              </a>
                                                                            )}
                                                                          </div>
                                                                        </div>
                                                                      </div>
      )}

                                                                      {/* Add Site Modal */}
                                                                      {showAddSiteModal && (
                                                                            <div className="fixed inset-0 z-50 bg-[#1a1f36]/40 backdrop-blur-[2px] flex items-center justify-center p-4">
                                                                              <div className="max-w-md w-full bg-white border border-[#e3e8ee] rounded-lg p-6 space-y-4 shadow-[0_15px_35px_rgba(60,66,87,0.12),0_5px_15px_rgba(0,0,0,0.06)] text-[#1a1f36]">
                                                                                <h2 className="text-base font-semibold text-[#1a1f36] border-b border-[#e3e8ee] pb-3">Create Construction Site</h2>

                                                                                  <form onSubmit={handleCreateSite} className="space-y-3.5">
                                                                                    <div>
                                                                                      <label className="text-[12.5px] font-medium text-[#3c4257] block mb-1">Site Name *</label>
                                                                                      <input
                                                                                        type="text"
                                                                                        required
                                                                                        placeholder="e.g. Andheri Office Commercial"
                                                                                        value={siteName}
                                                                                        onChange={(e) => setSiteName(e.target.value)}
                                                                                        className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                                                                                      />
                                                                                    </div>

                                                                                    <div>
                                                                                      <label className="text-[12.5px] font-medium text-[#3c4257] block mb-1">Address / Location</label>
                                                                                      <input
                                                                                        type="text"
                                                                                        placeholder="e.g. Plot 42, Andheri West, Mumbai"
                                                                                        value={siteAddress}
                                                                                        onChange={(e) => setSiteAddress(e.target.value)}
                                                                                        className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                                                                                      />
                                                                                    </div>

                                                                                    <div>
                                                                                      <label className="text-[12.5px] font-medium text-[#3c4257] block mb-1">Assigned Supervisor</label>
                                                                                      <select
                                                                                        value={selectedSupervisorId}
                                                                                        onChange={(e) => setSelectedSupervisorId(e.target.value)}
                                                                                        className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
                                                                                      >
                                                                                        <option value="">-- Select Supervisor --</option>
                                                                                        {supervisors.map((s) => (
                                                                                          <option key={s.id} value={s.id}>
                                                                                            {s.name} ({s.whatsappNumber})
                                                                                          </option>
                                                                                        ))}
                                                                                      </select>
                                                                                    </div>

                                                                                      <div className="flex items-center gap-2 pt-3 border-t border-[#e3e8ee]">
                                                                                        <button
                                                                                          type="button"
                                                                                          onClick={() => setShowAddSiteModal(false)}
                                                                                          className="flex-1 py-2 rounded-md bg-white hover:bg-[#f7f9fc] border border-[#d8dee4] text-[#3c4257] font-medium text-[13px] transition-colors"
                                                                                        >
                                                                                          Cancel
                                                                                        </button>
                                                                                        <button
                                                                                          type="submit"
                                                                                          disabled={submittingSite}
                                                                                          className="flex-1 py-2 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white font-medium text-[13px] transition-colors"
                                                                                        >
                                                                                          {submittingSite ? 'Creating...' : 'Create Site'}
                                                                                        </button>
                                                                                      </div>
                                                                                  </form>
                                                                              </div>
                                                                            </div>
      )}

                                                                            {/* Assign Worker Modal */}
                                                                            {selectedSiteForAssign && (
                                                                                    <div className="fixed inset-0 z-50 bg-[#1a1f36]/40 backdrop-blur-[2px] flex items-center justify-center p-4">
                                                                                      <div className="max-w-md w-full bg-white border border-[#e3e8ee] rounded-lg p-6 space-y-4 shadow-[0_15px_35px_rgba(60,66,87,0.12),0_5px_15px_rgba(0,0,0,0.06)] text-[#1a1f36]">
                                                                                        <h2 className="text-[15px] font-semibold text-[#1a1f36] border-b border-[#e3e8ee] pb-3">
                                                                                          Assign Worker to {selectedSiteForAssign.name}
                                                                                        </h2>

                                                                                        <form onSubmit={handleAssignWorker} className="space-y-4">
                                                                                          <div>
                                                                                            <label className="text-[12.5px] font-medium text-[#3c4257] block mb-1">Select Worker</label>
                                                                                            <select
                                                                                              required
                                                                                              value={assignWorkerId}
                                                                                              onChange={(e) => setAssignWorkerId(e.target.value)}
                                                                                              className="w-full px-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff]"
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
                                                                                                onClick={() => setSelectedSiteForAssign(null)}
                                                                                                className="flex-1 py-2 rounded-md bg-white hover:bg-[#f7f9fc] border border-[#d8dee4] text-[#3c4257] font-medium text-[13px] transition-colors"
                                                                                              >
                                                                                                Cancel
                                                                                              </button>
                                                                                              <button
                                                                                                type="submit"
                                                                                                disabled={submittingAssign}
                                                                                                className="flex-1 py-2 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white font-medium text-[13px] transition-colors"
                                                                                              >
                                                                                                {submittingAssign ? 'Assigning...' : 'Assign Worker'}
                                                                                              </button>
                                                                                            </div>
                                                                                        </form>
                                                                                      </div>
                                                                                    </div>
      )}
                                                                                </div>
                                                                                );
}
