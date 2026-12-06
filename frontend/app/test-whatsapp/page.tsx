'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { ArrowLeft, MessageSquare, CheckCircle, RefreshCw, AlertCircle, Camera, Play, Upload, UserCheck, ShieldAlert, Sparkles } from 'lucide-react';
import { AttendanceSessionsService } from '@/services/attendanceSessions.service';
import { SeedService } from '@/services/seed.service';
import type { AttendanceSession } from '@/types/attendance';
import { compressImageFile } from '@/lib/image-compress';

interface RecognizedWorkerInfo {
  id: string;
  name: string;
  code: string;
}

interface AnalysisResultData {
  totalFacesDetected: number;
  recognizedCount: number;
  recognizedWorkers: RecognizedWorkerInfo[];
  diagnosticLogs?: string[];
  facesDetail?: {
    workerId: string | null;
    status: string;
    confidence: number;
    distance: number;
  }[];
}

export default function TestWhatsAppPage() {
  const [sessions, setSessions] = useState<AttendanceSession[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [seeding, setSeeding] = useState<boolean>(false);
  const [simulating, setSimulating] = useState<boolean>(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Manual Photo AI Recognition Tester State
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [analyzingFile, setAnalyzingFile] = useState<boolean>(false);
  const [analysisResult, setAnalysisResult] = useState<AnalysisResultData | null>(null);
  const [liveLogs, setLiveLogs] = useState<string[]>([]);

  const loadLogs = async () => {
    setLoading(true);
    try {
      const activeSessions = await AttendanceSessionsService.getAttendanceSessions();
      setSessions(activeSessions);
    } catch (err) {
      console.error('Error loading WhatsApp session logs:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
  }, []);

  const handleSeedData = async () => {
    setSeeding(true);
    setNotice(null);
    try {
      const res = await SeedService.seedTestData();
      setNotice(
        `Seeded successfully! ${res.workersCreated} workers, ${res.sitesCreated} sites, ${res.embeddingsCreated} SFace embeddings.`
      );
      await loadLogs();
    } catch (err) {
      console.error('Error seeding test data:', err);
      setNotice('Failed to seed test data. Check console.');
    } finally {
      setSeeding(false);
    }
  };

  const handleSimulatePhotoSubmit = async () => {
    setSimulating(true);
    setNotice(null);
    try {
      const res = await fetch('/api/webhooks/simulate-whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ senderNumber: '+918418082692' }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setNotice('Group photo processed! Workers recognized & WhatsApp report dispatched to +918418082692.');
      } else {
        setNotice(`Simulation notice: ${data.error || 'Check server logs'}`);
      }
      await loadLogs();
    } catch (err) {
      console.error('Error running simulation:', err);
      setNotice('Simulation error occurred.');
    } finally {
      setSimulating(false);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setSelectedFile(file);
      setPreviewUrl(URL.createObjectURL(file));
      setAnalysisResult(null);
      setLiveLogs([]);
    }
  };

  const handleManualAnalyzePhoto = async () => {
    if (!selectedFile) return;
    setAnalyzingFile(true);
    setAnalysisResult(null);

    const startTime = new Date().toLocaleTimeString('en-US', { hour12: false });
    setLiveLogs([
      `[${startTime}] Starting AI Analysis for file: ${selectedFile.name}...`,
      `[${startTime}] Uploading image payload & calling /api/test-ai-upload...`
    ]);

    try {
      const compressed = await compressImageFile(selectedFile, 1280, 0.85);
      const formData = new FormData();
      formData.append('file', compressed);

      const res = await fetch('/api/test-ai-upload', {
        method: 'POST',
        body: formData,
      });

      let data: any = {};
      try {
        data = await res.json();
      } catch {
        throw new Error(
          res.status === 413
            ? 'Image file too large for server.'
            : `Server returned HTTP ${res.status}`
        );
      }
      if (res.ok && data.success) {
        setAnalysisResult(data as AnalysisResultData);
        if (data.diagnosticLogs && Array.isArray(data.diagnosticLogs)) {
          setLiveLogs(data.diagnosticLogs);
        }
      } else {
        alert(`Analysis error: ${data.error || 'Failed to analyze image'}`);
        if (data.diagnosticLogs && Array.isArray(data.diagnosticLogs)) {
          setLiveLogs(data.diagnosticLogs);
        }
      }
    } catch (err: any) {
      console.error('Error in manual AI photo analysis:', err);
      alert('Error analyzing photo');
      const errTime = new Date().toLocaleTimeString('en-US', { hour12: false });
      setLiveLogs((prev) => [...prev, `[${errTime}] ERROR: ${err?.message || 'Network exception'}`]);
    } finally {
      setAnalyzingFile(false);
    }
  };

  return (
      <div className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-8 space-y-6">
        {/* Header */}
          <div className="flex items-center justify-between border-b border-[#e3e8ee] pb-4">
            <div>
              <h1 className="text-2xl font-semibold text-[#1a1f36] tracking-tight">WhatsApp Attendance Monitor</h1>
              <p className="text-[13px] text-[#4f566b] mt-0.5">WhatsApp live diagnostics &amp; AI recognition testing</p>
            </div>

            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white border border-[#d8dee4] text-[12.5px] font-medium text-[#3c4257] hover:bg-[#f7f9fc] transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#697386]" />
              <span>Dashboard</span>
            </Link>
          </div>

          {notice && (
              <div className="p-3.5 rounded-md bg-[#f7f9fc] border border-[#e3e8ee] text-[#1a1f36] text-[13px] font-medium flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CheckCircle className="w-4 h-4 text-[#635bff] shrink-0" />
                  <span>{notice}</span>
                </div>
              </div>
      )}

              {/* Action Bar */}
                <div className="border border-[#e3e8ee] rounded-lg bg-white p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <MessageSquare className="w-4 h-4 text-[#635bff]" />
                      <div>
                        <h2 className="text-[14.5px] font-semibold text-[#1a1f36]">Live Webhook Receiver &amp; Test Engine</h2>
                        <p className="text-[12.5px] text-[#697386]">Receives WhatsApp selfies &amp; dispatches reports</p>
                      </div>
                    </div>

                    <button
                      onClick={loadLogs}
                      className="p-1.5 rounded-md bg-white border border-[#d8dee4] hover:bg-[#f7f9fc] text-[#4f566b] transition-colors"
                      title="Refresh Logs"
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                  </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#e3e8ee]">
                      <button
                        onClick={handleSimulatePhotoSubmit}
                        disabled={simulating}
                        className="py-2 px-4 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white font-medium text-[13px] flex items-center justify-center gap-2 transition-colors"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>{simulating ? 'Processing SFace AI...' : 'Run WhatsApp Group Photo AI Test'}</span>
                      </button>

                      <button
                        onClick={handleSeedData}
                        disabled={seeding}
                        className="py-2 px-4 rounded-md bg-white hover:bg-[#f7f9fc] text-[#3c4257] font-medium text-[13px] flex items-center justify-center gap-2 border border-[#d8dee4] transition-colors"
                      >
                        <span>{seeding ? 'Seeding...' : 'Seed SFace Embeddings'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Direct Photo AI Recognition Tester */}
                      <div className="border border-[#e3e8ee] rounded-lg bg-white p-5 space-y-4">
                        <div className="flex items-center gap-2 border-b border-[#e3e8ee] pb-3">
                          <Sparkles className="w-4 h-4 text-[#635bff]" />
                          <div>
                              <h2 className="text-[14.5px] font-semibold text-[#1a1f36]">Direct Photo AI Recognition Tester</h2>
                              <p className="text-[12.5px] text-[#697386]">
                                Upload any photo (WhatsApp selfie / street photo / building) to test AI face recognition output
                              </p>
                          </div>
                        </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
                            {/* File Upload Box */}
                            <div className="space-y-3">
                                  <label className="block p-5 rounded-md border border-dashed border-[#cbd5e1] bg-[#f7f9fc] hover:bg-[#edf1f7] cursor-pointer text-center transition-colors">
                                    <Upload className="w-5 h-5 text-[#635bff] mx-auto mb-1.5" />
                                    <span className="text-[13px] font-medium text-[#1a1f36] block">
                                      {selectedFile ? selectedFile.name : 'Select or Drop Any WhatsApp Image File'}
                                    </span>
                                    <span className="text-[11.5px] text-[#697386] block mt-0.5">Supports JPG, PNG, JPEG</span>
                                    <input
                                      type="file"
                                      accept="image/*"
                                      onChange={handleFileSelect}
                                      className="hidden"
                                    />
                                  </label>

                                  {previewUrl && (
                                    <div className="space-y-3">
                                        <div className="relative rounded-md overflow-hidden border border-[#e3e8ee] bg-[#f7f9fc] max-h-48 flex items-center justify-center">
                                          {/* eslint-disable-next-line @next/next/no-img-element */}
                                          <img src={previewUrl} alt="Upload preview" className="max-h-48 w-auto object-contain" />
                                        </div>

                                        <button
                                          onClick={handleManualAnalyzePhoto}
                                          disabled={analyzingFile}
                                          className="w-full py-2 px-4 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white font-medium text-[13px] flex items-center justify-center gap-2 transition-colors"
                                        >
                                          <Sparkles className="w-4 h-4" />
                                          <span>{analyzingFile ? 'YuNet AI Scanning Faces & Generating Logs...' : 'Analyze Photo with YuNet AI'}</span>
                                        </button>
                                      </div>
            )}
                                    </div>

          {/* AI Analysis Output Display */}
                                      <div className="p-4 rounded-md bg-[#f7f9fc] border border-[#e3e8ee] space-y-4 min-h-[220px]">
                                        <h3 className="text-[12.5px] font-semibold text-[#3c4257] border-b border-[#e3e8ee] pb-2 flex items-center justify-between">
                                          <span>YuNet AI Output Analysis</span>
                                          {analyzingFile && (
                                              <span className="text-[11.5px] text-[#635bff] flex items-center gap-1 font-medium">
                                                <RefreshCw className="w-3 h-3 animate-spin" /> Processing...
                                              </span>
              )}
                                            </h3>

            {!analysisResult ? (
                                              <div className="py-8 text-center text-[12.5px] text-[#697386] space-y-2">
                                                <p>Upload a photo on the left and click <strong className="text-[#1a1f36]">Analyze Photo with YuNet AI</strong> to execute face detection &amp; generate live diagnostic logs.</p>
                                              </div>
                                              ) : (
                                                    <div className="space-y-3 text-[13px]">
                                                      <div className="grid grid-cols-2 divide-x divide-[#e3e8ee] rounded-md bg-white border border-[#e3e8ee]">
                                                        <div className="p-3">
                                                          <span className="text-[11.5px] text-[#697386] block">Detected Faces</span>
                                                          <span className="text-base font-semibold text-[#1a1f36] tabular-nums">{analysisResult.totalFacesDetected}</span>
                                                        </div>
                                                          <div className="p-3">
                                                            <span className="text-[11.5px] text-[#697386] block">Recognized Workers</span>
                                                            <span className="text-base font-semibold text-emerald-700 tabular-nums">{analysisResult.recognizedCount}</span>
                                                          </div>
                                                        </div>

                                                        {analysisResult.totalFacesDetected === 0 ? (
                                                              <div className="p-3 rounded-md bg-amber-50 border border-amber-200 text-amber-800 space-y-1">
                                                                <div className="flex items-center gap-1.5 font-medium text-[12.5px]">
                                                                  <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                                                                  <span>0 Human Faces Detected</span>
                                                                </div>
                                                                  <p className="text-[12px] text-amber-700">
                                                                    YuNet Deep Learning AI scanned this photo and found 0 human faces (Non-human / Street / Building image).
                                                                  </p>
                                                              </div>
                                                              ) : (
                                                              <div className="space-y-2">
                                                                <span className="font-medium text-[#1a1f36] block">Recognized Workers:</span>
                                                                {analysisResult.recognizedWorkers.length === 0 ? (
                      <span className="text-amber-700 font-medium block">None matched within threshold</span>
                                                                ) : (
                                                                  <div className="space-y-2">
                                                                    {analysisResult.recognizedWorkers.map((w) => (
                                                                      <div
                                                                        key={w.id}
                                                                        className="p-2.5 rounded-md bg-white border border-[#e3e8ee] flex items-center justify-between text-[12.5px]"
                                                                      >
                                                                        <div className="flex items-center gap-2">
                                                                          <UserCheck className="w-4 h-4 text-emerald-600" />
                                                                          <div>
                                                                            <span className="font-medium text-[#1a1f36]">{w.name}</span>
                                                                            <span className="text-[11.5px] text-[#697386] ml-1.5">({w.code})</span>
                                                                          </div>
                                                                        </div>
                                                                          <span className="text-[11px] font-medium text-emerald-700 px-2 py-0.5 rounded bg-emerald-50">
                                                                            Present
                                                                          </span>
                                                                      </div>
                                                                    ))}
                                                                  </div>
                                                                )}
                                                              </div>
                )}
                                                            </div>
            )}

                                                            {liveLogs.length > 0 && (
                                                                  <div className="p-3.5 rounded-md bg-[#1a1f36] text-slate-200 font-mono text-[11px] space-y-1 max-h-48 overflow-y-auto">
                                                                    <div className="text-slate-400 font-medium border-b border-slate-700 pb-1 mb-1.5 flex items-center justify-between">
                                                                      <span>LIVE DIAGNOSTIC LOGS</span>
                                                                      <span className="text-[10px] text-emerald-400">READY</span>
                                                                    </div>
                                                                    {liveLogs.map((log, i) => (
                                                                      <div key={i} className="leading-tight text-slate-300">
                                                                        {log}
                                                                      </div>
                                                                    ))}
                                                                  </div>
            )}
                                                                </div>
                                                              </div>
      </div>

      {/* Session Logs Feed */}
                                                        <div className="space-y-3">
                                                            <h2 className="text-[14px] font-semibold text-[#1a1f36]">
                                                              Received WhatsApp Attendance Sessions ({sessions.length})
                                                            </h2>

                                                            {loading ? (
          <div className="py-8 text-center text-[13px] text-[#697386]">Checking live session records...</div>
                                                            ) : sessions.length === 0 ? (
                                                                  <div className="border border-[#e3e8ee] rounded-lg bg-white p-8 text-center space-y-2">
                                                                    <AlertCircle className="w-7 h-7 text-[#8792a2] mx-auto" />
                                                                    <p className="text-[14px] font-semibold text-[#1a1f36]">No sessions recorded yet today</p>
                                                                    <p className="text-[13px] text-[#697386]">
                                                                      When a WhatsApp photo is received or simulated, it will appear here with processing status.
                                                                    </p>
                                                                  </div>
                                                                  ) : (
                                                                    <div className="border border-[#e3e8ee] rounded-lg bg-white divide-y divide-[#e3e8ee]">
                                                                      {sessions.map((s) => (
                                                                        <div
                                                                          key={s.id}
                                                                          className="p-4 space-y-1.5"
                                                                        >
                                                                            <div className="flex items-center justify-between text-[13px]">
                                                                              <div className="flex items-center gap-2">
                                                                                <span className="font-medium text-[#1a1f36]">{s.siteId}</span>
                                                                                <span className="text-[12px] text-[#697386] tabular-nums">({s.date})</span>
                                                                              </div>

                                                                                <span className="px-2 py-0.5 rounded font-medium text-[11px] capitalize bg-emerald-50 text-emerald-700">
                                                                                  {s.status}
                                                                                </span>
                                                                            </div>

                                                                              <div className="text-[12px] text-[#697386] flex items-center justify-between">
                                                                                <span>Sender: {s.whatsappSenderNumber || 'WhatsApp Sender'}</span>
                                                                                <span className="font-mono text-[11.5px]">Message ID: {s.whatsappMessageId || 'N/A'}</span>
                                                                              </div>

                                                                              {s.attendancePhotoUrl && (
                                                                                  <div className="pt-2">
                                                                                    <a
                                                                                      href={s.attendancePhotoUrl}
                                                                                      target="_blank"
                                                                                      rel="noopener noreferrer"
                                                                                      className="inline-flex items-center gap-1.5 text-[12px] text-[#635bff] font-medium hover:underline"
                                                                                    >
                                                                                      <Camera className="w-3.5 h-3.5" />
                                                                                      <span>View Saved Attendance Photo</span>
                                                                                    </a>
                                                                                  </div>
                )}
                                                                                </div>
                                                                              ))}
                                                                            </div>
        )}
                                                                          </div>
                                                                        </div>
                                                                      );
}
