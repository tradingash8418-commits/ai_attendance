'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useParams } from 'next/navigation';
import {
  MapPin,
  ShieldCheck,
  AlertTriangle,
  RefreshCw,
  MessageCircle,
  Building2,
  Navigation,
} from 'lucide-react';

type StepState =
  | 'idle'
  | 'requesting_location'
  | 'verifying'
  | 'verified'
  | 'error';

interface VerificationResult {
  siteName?: string;
  siteAddress?: string;
  distanceMeters?: number;
  radiusMeters?: number;
  checkInToken?: string;
  whatsappUrl?: string;
  error?: string;
  message?: string;
}

export default function WorkerCheckInPage() {
  const params = useParams();
  const siteToken = params?.siteToken as string;

  const [step, setStep] = useState<StepState>('idle');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [errorDetails, setErrorDetails] = useState<string>('');
  const [result, setResult] = useState<VerificationResult | null>(null);

  const startVerification = useCallback(() => {
    if (!siteToken) {
      setStep('error');
      setErrorMessage('Invalid QR Code. No site token detected.');
      return;
    }

    if (!navigator.geolocation) {
      setStep('error');
      setErrorMessage('Your browser or phone does not support GPS Geolocation.');
      return;
    }

    setStep('requesting_location');
    setErrorMessage('');
    setErrorDetails('');

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        setStep('verifying');

        try {
          const res = await fetch('/api/checkin/location', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ siteToken, latitude, longitude }),
          });

          const data: VerificationResult & { verified: boolean } = await res.json();

          if (data.verified && data.whatsappUrl) {
            setResult(data);
            setStep('verified');

            // Auto-redirect to WhatsApp after 1 second
            setTimeout(() => {
              window.location.href = data.whatsappUrl!;
            }, 1200);
          } else {
            setStep('error');
            if (data.error === 'OUTSIDE_GEOFENCE') {
              setErrorMessage("You're outside the allowed site area.");
              setErrorDetails(
                `Distance from site: ${Math.round(data.distanceMeters || 0)}m (Allowed: ${data.radiusMeters || 150}m)`
              );
            } else if (data.error === 'LOCATION_NOT_CONFIGURED') {
              setErrorMessage('Site location is not configured. Please contact the supervisor.');
            } else if (data.error === 'SITE_INACTIVE') {
              setErrorMessage('Check-in is currently unavailable for this site.');
            } else {
              setErrorMessage(data.message || 'Unable to verify your location. Please try again.');
            }
          }
        } catch (err: any) {
          setStep('error');
          setErrorMessage('Network or server error. Please check your connection and retry.');
        }
      },
      (geoErr) => {
        setStep('error');
        if (geoErr.code === geoErr.PERMISSION_DENIED) {
          setErrorMessage('Location permission is required for site check-in.');
          setErrorDetails('Please enable location access in your browser / phone settings and tap Retry.');
        } else if (geoErr.code === geoErr.POSITION_UNAVAILABLE) {
          setErrorMessage('GPS signal is currently unavailable.');
          setErrorDetails('Please ensure your phone GPS / Location is turned ON.');
        } else if (geoErr.code === geoErr.TIMEOUT) {
          setErrorMessage('GPS request timed out. Please try again.');
        } else {
          setErrorMessage('Unable to obtain your GPS location.');
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      }
    );
  }, [siteToken]);

  useEffect(() => {
    startVerification();
  }, [startVerification]);

  return (
        <div className="min-h-screen bg-[#f7f9fc] text-[#1a1f36] flex flex-col items-center justify-center p-4 selection:bg-[#635bff] selection:text-white font-sans">
          <div className="w-full max-w-sm bg-white border border-[#e3e8ee] rounded-lg p-6 shadow-[0_15px_35px_rgba(60,66,87,0.08),0_5px_15px_rgba(0,0,0,0.04)] space-y-6 text-center">
            {/* Branding Header */}
            <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-[#f7f9fc] border border-[#e3e8ee] text-[#4f566b] text-[11px] font-medium">
                  <Building2 className="w-3.5 h-3.5 text-[#635bff]" />
                  <span>Site Check-In</span>
                </div>
                <h1 className="text-lg font-semibold text-[#1a1f36] tracking-tight pt-1">Contractor AI</h1>
                <p className="text-[12.5px] text-[#697386]">Worker Attendance via Site QR</p>
              </div>

              {/* Dynamic State Panels */}

              {/* 1. Requesting / Verifying State */}
              {(step === 'idle' || step === 'requesting_location' || step === 'verifying') && (
                <div className="py-8 space-y-4">
                    <div className="relative w-14 h-14 mx-auto flex items-center justify-center">
                      <div className="absolute inset-0 rounded-full border-2 border-[#e3e8ee] border-t-[#635bff] animate-spin" />
                      <Navigation className="w-5 h-5 text-[#635bff]" />
                    </div>

                    <div className="space-y-1">
                        <h2 className="text-[15px] font-semibold text-[#1a1f36]">
                          {step === 'requesting_location'
                            ? 'Requesting GPS Location...'
                            : 'Verifying Site Geofence...'}
                        </h2>
                          <p className="text-[12.5px] text-[#697386] max-w-[240px] mx-auto">
                            {step === 'requesting_location'
                              ? 'Please allow location permission when prompted by your phone browser.'
                              : 'Matching your physical location with the site boundary.'}
                          </p>
                        </div>
                    </div>
        )}

                    {/* 2. Verified State */}
                    {step === 'verified' && result && (
                          <div className="py-6 space-y-4">
                            <div className="w-12 h-12 mx-auto rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
                              <ShieldCheck className="w-6 h-6" />
                            </div>

                            <div className="space-y-1">
                                <span className="text-[11.5px] font-medium text-emerald-700">
                                  Location Verified
                                </span>
                                <h2 className="text-base font-semibold text-[#1a1f36]">{result.siteName}</h2>
                                {result.siteAddress && (
                <p className="text-[12.5px] text-[#697386] flex items-center justify-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[#8792a2] shrink-0" />
                  <span>{result.siteAddress}</span>
                </p>
              )}
            </div>

            <div className="rounded-md bg-[#f7f9fc] border border-[#e3e8ee] p-3 text-[12.5px] text-[#3c4257] space-y-0.5">
              <p className="font-medium text-emerald-700">Opening WhatsApp automatically...</p>
              <p className="text-[11.5px] text-[#697386]">Send your selfie on WhatsApp to finish check-in</p>
            </div>

            <a
              href={result.whatsappUrl}
              className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-[13.5px] transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Tap to Open WhatsApp</span>
            </a>
          </div>
                                )}

                                {/* 3. Error State */}
                                {step === 'error' && (
                                      <div className="py-6 space-y-4">
                                        <div className="w-12 h-12 mx-auto rounded-full bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600">
                                          <AlertTriangle className="w-6 h-6" />
                                        </div>

                                          <div className="space-y-1">
                                            <h2 className="text-[15px] font-semibold text-rose-700">{errorMessage}</h2>
                                            {errorDetails && <p className="text-[12.5px] text-[#697386]">{errorDetails}</p>}
                                          </div>

                                          <button
                                            onClick={startVerification}
                                            className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-md bg-white hover:bg-[#f7f9fc] text-[#3c4257] font-medium text-[13px] border border-[#d8dee4] transition-colors"
                                          >
                                            <RefreshCw className="w-4 h-4 text-[#697386]" />
                                            <span>Try Again</span>
                                          </button>
                                        </div>
        )}

                                        {/* Footer info */}
                                          <div className="pt-3 border-t border-[#e3e8ee] text-[11px] text-[#8792a2]">
                                            Scan QR → Allow Location → Send Selfie → Done
                                          </div>
                                        </div>
                                      </div>
                                      );
}
