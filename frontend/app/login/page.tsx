'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { AuthService } from '@/services/auth.service';
import { UserProfileService } from '@/services/user-profile.service';
import {
  HardHat,
  Lock,
  Mail,
  User,
  Phone,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
} from 'lucide-react';

export default function LoginPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();

  const [isSignUp, setIsSignUp] = useState<boolean>(false);
  const [displayName, setDisplayName] = useState<string>('');
  const [whatsappNumber, setWhatsappNumber] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // If already logged in, redirect to dashboard
  useEffect(() => {
    if (!authLoading && user) {
      router.replace('/dashboard');
    }
  }, [user, authLoading, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) {
      setErrorMessage('Please enter both email and password.');
      return;
    }
    if (isSignUp && !whatsappNumber.trim()) {
      setErrorMessage('Please enter your WhatsApp mobile number for AI payment verification.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      if (isSignUp) {
        const newUser = await AuthService.signUpWithEmail(email, password, displayName);
        if (newUser) {
          await UserProfileService.getOrCreateUserProfile(newUser, { whatsappNumber });
        }
        setSuccessMessage('Account created & WhatsApp registered successfully! Redirecting...');
      } else {
        await AuthService.signInWithEmail(email, password);
        setSuccessMessage('Signed in successfully! Redirecting...');
      }
      setTimeout(() => {
        router.push('/dashboard');
      }, 500);
    } catch (err: any) {
      console.error('Authentication error:', err);
      let userMsg = 'Authentication failed. Please try again.';
      if (err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password' || err.code === 'auth/user-not-found') {
        userMsg = 'Invalid email or password. Please check your credentials.';
      } else if (err.code === 'auth/email-already-in-use') {
        userMsg = 'This email is already registered. Please sign in instead.';
      } else if (err.code === 'auth/weak-password') {
        userMsg = 'Password must be at least 6 characters.';
      } else if (err.code === 'auth/invalid-email') {
        userMsg = 'Please enter a valid email address.';
      } else if (err.message) {
        userMsg = err.message;
      }
      setErrorMessage(userMsg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setIsSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      await AuthService.signInWithGoogle();
      router.push('/dashboard');
    } catch (err: any) {
      console.error('Google Sign-in error:', err);
      if (err.code !== 'auth/popup-closed-by-user') {
        setErrorMessage(err.message || 'Google Sign-in failed.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!email.trim()) {
      setErrorMessage('Please enter your email above to reset password.');
      return;
    }
    setIsSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      await AuthService.sendPasswordReset(email);
      setSuccessMessage('Password reset link sent to your email.');
    } catch (err: any) {
      setErrorMessage(err.message || 'Could not send password reset email.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
        <div className="min-h-screen bg-[#f7f9fc] flex flex-col items-center justify-center p-4 selection:bg-[#635bff] selection:text-white font-sans">
          <div className="w-full max-w-md bg-white border border-[#e3e8ee] rounded-lg p-8 shadow-[0_15px_35px_rgba(60,66,87,0.08),0_5px_15px_rgba(0,0,0,0.04)] space-y-6">
            {/* Brand Header */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-md bg-[#1a1f36] flex items-center justify-center text-white">
                        <HardHat className="w-4 h-4" />
                      </div>
                      <h1 className="text-xl font-semibold text-[#1a1f36] tracking-tight">
                        Contractor AI
                      </h1>
                    </div>
                    <p className="text-[13px] text-[#4f566b]">
                      {isSignUp ? 'Create your contractor admin account' : 'Sign in to your construction management portal'}
                    </p>
                  </div>

                  {/* Feedback Notices */}
                  {errorMessage && (
                      <div className="p-3 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-[12.5px] font-medium flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                        <span>{errorMessage}</span>
                      </div>
        )}

                      {successMessage && (
                          <div className="p-3 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-[12.5px] font-medium flex items-center gap-2">
                            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                            <span>{successMessage}</span>
                          </div>
        )}

                          {/* Google 1-Click Sign-In */}
                          <button
                            type="button"
                            onClick={handleGoogleSignIn}
                            disabled={isSubmitting}
                            className="w-full py-2.5 px-4 rounded-md bg-white hover:bg-[#f7f9fc] border border-[#d8dee4] text-[#3c4257] font-medium text-[13px] flex items-center justify-center gap-2.5 transition-colors shadow-[0_1px_1px_rgba(0,0,0,0.03)]"
                          >
                            <svg className="w-4 h-4" viewBox="0 0 24 24">
                              <path
                                fill="#4285F4"
                                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                              />
                              <path
                                fill="#34A853"
                                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                              />
                              <path
                                fill="#FBBC05"
                                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                              />
                              <path
                                fill="#EA4335"
                                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                              />
                            </svg>
                            <span>Continue with Google</span>
                          </button>

                          <div className="relative flex items-center justify-center">
                              <div className="border-t border-[#e3e8ee] w-full"></div>
                              <span className="bg-white px-3 text-[11px] font-medium text-[#8792a2] absolute">
                                or with email
                              </span>
                          </div>

                          {/* Email / Password Form */}
                            <form onSubmit={handleSubmit} className="space-y-4">
                              {isSignUp && (
                                <>
                                  <div>
                                    <label className="text-[12.5px] font-medium text-[#3c4257] block mb-1">Full Name</label>
                                    <div className="relative">
                                      <User className="w-4 h-4 text-[#8792a2] absolute left-3 top-2.5" />
                                      <input
                                        type="text"
                                        placeholder="e.g. Ramesh Contractor"
                                        value={displayName}
                                        onChange={(e) => setDisplayName(e.target.value)}
                                        className="w-full pl-9 pr-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff] focus:ring-2 focus:ring-[#635bff]/15"
                                      />
                                    </div>
                                  </div>

                                  <div>
                                    <label className="text-[12.5px] font-medium text-[#3c4257] block mb-1">WhatsApp Mobile Number *</label>
                                    <div className="relative">
                                      <Phone className="w-4 h-4 text-[#8792a2] absolute left-3 top-2.5" />
                                      <input
                                        type="tel"
                                        required
                                        placeholder="e.g. 9876543210"
                                        value={whatsappNumber}
                                        onChange={(e) => setWhatsappNumber(e.target.value)}
                                        className="w-full pl-9 pr-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff] focus:ring-2 focus:ring-[#635bff]/15"
                                      />
                                    </div>
                                  </div>
                                </>
                              )}

                              <div>
                                <label className="text-[12.5px] font-medium text-[#3c4257] block mb-1">Email address</label>
                                <div className="relative">
                                  <Mail className="w-4 h-4 text-[#8792a2] absolute left-3 top-2.5" />
                                  <input
                                    type="email"
                                    required
                                    placeholder="admin@contractor.ai"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    className="w-full pl-9 pr-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff] focus:ring-2 focus:ring-[#635bff]/15"
                                  />
                                </div>
                              </div>

                              <div>
                                <div className="flex items-center justify-between mb-1">
                                  <label className="text-[12.5px] font-medium text-[#3c4257]">Password</label>
                                  {!isSignUp && (
                                    <button
                                      type="button"
                                      onClick={handleForgotPassword}
                                      className="text-[12px] font-medium text-[#635bff] hover:text-[#5469d4]"
                                    >
                                      Forgot password?
                                    </button>
                                  )}
                                </div>
                                <div className="relative">
                                  <Lock className="w-4 h-4 text-[#8792a2] absolute left-3 top-2.5" />
                                  <input
                                    type="password"
                                    required
                                    placeholder="••••••••"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    className="w-full pl-9 pr-3 py-2 rounded-md bg-white border border-[#d8dee4] text-[13px] text-[#1a1f36] focus:outline-none focus:border-[#635bff] focus:ring-2 focus:ring-[#635bff]/15"
                                  />
                                </div>
                              </div>

                              <button
                                type="submit"
                                disabled={isSubmitting}
                                className="w-full py-2.5 px-4 rounded-md bg-[#635bff] hover:bg-[#5469d4] text-white font-medium text-[13.5px] flex items-center justify-center gap-2 transition-colors mt-1"
                              >
                                <span>{isSubmitting ? 'Please wait...' : isSignUp ? 'Create Admin Account' : 'Sign in'}</span>
                                <ArrowRight className="w-4 h-4" />
                              </button>
                            </form>

                            {/* Toggle Login vs Register */}
                              <div className="pt-3 text-center text-[12.5px] text-[#697386] border-t border-[#e3e8ee]">
                                {isSignUp ? (
                                  <p>
                                    Already have an account?{' '}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setIsSignUp(false);
                                        setErrorMessage(null);
                                        setSuccessMessage(null);
                                      }}
                                      className="font-medium text-[#635bff] hover:text-[#5469d4]"
                                    >
                                      Sign in
                                    </button>
                                  </p>
                                ) : (
                                  <p>
                                    Need a new contractor account?{' '}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setIsSignUp(true);
                                        setErrorMessage(null);
                                        setSuccessMessage(null);
                                      }}
                                      className="font-medium text-[#635bff] hover:text-[#5469d4]"
                                    >
                                      Create account
                                    </button>
                                  </p>
                                )}
                              </div>

                              {/* Security badge */}
                                <div className="flex items-center justify-center gap-1.5 text-[11px] text-[#8792a2]">
                                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                                  <span>Secured by Firebase Authentication</span>
                                </div>
                              </div>
                            </div>
                            );
}
