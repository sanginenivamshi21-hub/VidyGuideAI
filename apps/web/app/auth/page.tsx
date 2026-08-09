'use client';

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { RefreshCw, Lock, Mail, User as UserIcon, ShieldAlert, Send , Leaf } from 'lucide-react';
import { api } from '@/lib/api';
import { ROUTES } from '@/lib/routes';
import { getUserFromStorage, purgeUserSession, USER_STORAGE_KEY } from '@/lib/userSession';
import { useAuth } from '@/hooks/useAuth';

export default function AuthPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isAuthenticated, login, register, verifyOtp, resendOtp } = useAuth();
  const [mode, setMode] = useState<'login' | 'register' | 'otp' | 'forgot' | 'reset'>('login');
  
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpPurpose, setOtpPurpose] = useState('register');
  
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (searchParams.get('mode') === 'register') setMode('register');
  }, [searchParams]);

  useEffect(() => {
    if (isAuthenticated) router.push(ROUTES.DASHBOARD);
  }, [isAuthenticated, router]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);

    const result = await login(email, password);
    if (!result.success) {
      if (result.requiresOtp) {
        setOtpPurpose(result.purpose || 'login');
        setMode('otp');
        setMessage('Please check your email and enter the verification code to complete sign in.');
      } else {
        setError(result.error || 'Invalid credentials. Please try again.');
      }
    }
    setLoading(false);
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);

    const result = await register(username, email, password, fullName);
    if (result.success) {
      setOtpPurpose('register');
      setMode('otp');
      setMessage('Account created! A 6-digit verification code has been sent to your email. Please check your inbox (and spam folder).');
    } else {
      setError(result.error || 'Registration failed. Email or username might already exist.');
    }
    setLoading(false);
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);

    const result = await verifyOtp(email, otpCode, otpPurpose);
    if (!result.success) {
      setError(result.error || 'Verification failed. Check your code and try again.');
    } else {
      setMessage('Verification successful! Redirecting to dashboard...');
      setTimeout(() => router.push(ROUTES.DASHBOARD), 500);
    }
    setLoading(false);
  };

  const handleResendOtp = async () => {
    setError('');
    setMessage('');
    setResending(true);

    const passwordForResend = otpPurpose === 'login' || otpPurpose === 'register' ? password : undefined;
    const result = await resendOtp(email, otpPurpose, passwordForResend);

    if (!result.success) {
      setError(result.error || 'Unable to resend verification code.');
    } else {
      setMessage('A new verification code has been sent to your email.');
    }
    setResending(false);
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);

    try {
      await api('/auth/forgot-password', {
        method: 'POST',
        body: { email },
      });

      setMessage('If an account exists, a 6-digit verification code has been sent to your email.');
      setMode('reset');
      setOtpCode('');
    } catch (err: any) {
      setError(err.message || 'Unable to process request. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);

    try {
      await api('/auth/reset-password', {
        method: 'POST',
        body: { email, code: otpCode, password },
      });

      setMessage('Password reset successful! You can now sign in with your new password.');
      setMode('login');
      setPassword('');
      setOtpCode('');
    } catch (err: any) {
      setError(err.message || 'Unable to reset password. Make sure the code is correct.');
    } finally {
      setLoading(false);
    }
  };

  const handleGuest = () => {
    const guestUser = { id: null, username: 'Guest', fullName: 'Guest Candidate', email: '', isVerified: true };
    // Switching to guest: purge the previous real user's client state.
    const prev = getUserFromStorage();
    if (prev && prev.id !== null) purgeUserSession(prev.id, true);
    else if (prev && prev.id === null) purgeUserSession(null, true);
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(guestUser));
    router.push(ROUTES.CAREER);
  };

  const changeMode = (newMode: typeof mode) => {
    setError('');
    setMessage('');
    setMode(newMode);
  };

  return (
    <div className="min-h-[85vh] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md bg-[var(--bg-panel)] border-[var(--border-default)] rounded-3xl p-8 shadow-2xl flex flex-col gap-6 backdrop-blur-xl">
        <div className="text-center flex flex-col gap-2">
          <div
            className="w-16 h-16 rounded-3xl flex items-center justify-center mx-auto"
            style={{ backgroundColor: 'var(--accent-10)', border: '1px solid var(--accent-20)' }}
          >
            <Leaf size={28} style={{ color: 'var(--accent)' }} />
          </div>
          <h2 className="text-2xl font-extrabold text-[var(--text-primary)] tracking-tight">VidyGuideAI</h2>
          <p className="text-xs text-[var(--text-muted)]">
            Localized AI Career Counseling for Indian Students
          </p>
        </div>

        {error && (
          <div className="p-3.5 alert-error text-xs font-semibold flex items-center gap-2 rounded-xl animate-fadeIn">
            <ShieldAlert size={14} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {message && (
          <div
            className="p-3.5 text-xs font-semibold text-center rounded-xl animate-fadeIn"
            style={{ backgroundColor: 'var(--accent-10)', border: '1px solid var(--accent-20)', color: 'var(--accent)' }}
          >
            {message}
          </div>
        )}

        {/* LOGIN */}
        {mode === 'login' && (
          <form onSubmit={handleLogin} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="label">Email Address</label>
              <div className="relative">
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@gmail.com"
                  className="input-field input-field-icon"
                />
                <Mail size={16} className="absolute left-3.5 top-3.5 text-[var(--text-tertiary)]" />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex justify-between items-center">
                <label className="label">Password</label>
                <button
                  type="button"
                  onClick={() => changeMode('forgot')}
                  className="text-[10px] font-semibold text-[var(--accent)] hover:underline"
                >
                  Forgot Password?
                </button>
              </div>
              <div className="relative">
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••"
                  className="input-field input-field-icon"
                />
                <Lock size={16} className="absolute left-3.5 top-3.5 text-[var(--text-tertiary)]" />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full py-3 rounded-xl"
            >
              {loading && <RefreshCw className="animate-spin" size={14} />}
              <span>{loading ? 'Signing In...' : 'Sign In'}</span>
            </button>

            <div className="text-center mt-2">
              <span className="text-xs text-[var(--text-muted)]">
                New to VidyGuideAI?{' '}
                <button
                  type="button"
                  onClick={() => changeMode('register')}
                  className="text-[var(--accent)] hover:underline font-semibold"
                >
                  Create account
                </button>
              </span>
            </div>
          </form>
        )}

        {/* REGISTER */}
        {mode === 'register' && (
          <form onSubmit={handleRegister} className="flex flex-col gap-4 animate-fadeIn">
            <div className="flex flex-col gap-1.5">
              <label className="label">Full Name</label>
              <div className="relative">
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ravi Kumar"
                  className="input-field input-field-icon"
                />
                <UserIcon size={16} className="absolute left-3.5 top-3.5 text-[var(--text-tertiary)]" />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="label">Username</label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="ravikumar_12"
                className="input-field"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="label">Email Address</label>
              <div className="relative">
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@gmail.com"
                  className="input-field input-field-icon"
                />
                <Mail size={16} className="absolute left-3.5 top-3.5 text-[var(--text-tertiary)]" />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="label">Password (Min. 6 chars)</label>
              <div className="relative">
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••"
                  className="input-field input-field-icon"
                />
                <Lock size={16} className="absolute left-3.5 top-3.5 text-[var(--text-tertiary)]" />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full py-3 rounded-xl"
            >
              {loading && <RefreshCw className="animate-spin" size={14} />}
              <span>{loading ? 'Sending verification code...' : 'Register & Send OTP'}</span>
            </button>

            <div className="text-center mt-2">
              <span className="text-xs text-[var(--text-muted)]">
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => changeMode('login')}
                  className="text-[var(--accent)] hover:underline font-semibold"
                >
                  Sign In
                </button>
              </span>
            </div>
          </form>
        )}

        {/* OTP */}
        {mode === 'otp' && (
          <form onSubmit={handleVerifyOtp} className="flex flex-col gap-4 animate-fadeIn">
            <div className="flex flex-col gap-1.5">
              <label className="label text-center">
                Enter 6-Digit Verification Code
              </label>
              <p className="text-[10px] text-[var(--text-tertiary)] text-center">
                Sent to <span className="text-[var(--text-primary)] font-semibold">{email}</span>
              </p>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                maxLength={6}
                value={otpCode}
                onChange={(e) => {
                  const val = e.target.value.replace(/\D/g, '').slice(0, 6);
                  setOtpCode(val);
                  if (val.length === 6) {
                    setTimeout(() => {
                      const form = e.target.closest('form');
                      if (form) form.requestSubmit();
                    }, 100);
                  }
                }}
                placeholder="123456"
                className="input-field text-center tracking-[0.5em] font-mono font-bold"
              />
            </div>

            <button
              type="submit"
              disabled={loading || otpCode.length !== 6}
              className="btn-primary w-full py-3 rounded-xl"
            >
              {loading && <RefreshCw className="animate-spin" size={14} />}
              <span>{loading ? 'Verifying code...' : 'Verify Code'}</span>
            </button>

            <div className="flex flex-col items-center gap-2 mt-2">
              <button
                type="button"
                onClick={handleResendOtp}
                disabled={resending}
                className="flex items-center gap-1.5 text-xs text-[var(--accent)] hover:underline font-semibold disabled:text-[var(--text-tertiary)] disabled:pointer-events-none"
              >
                {resending ? (
                  <><RefreshCw size={12} className="animate-spin" /> Resending...</>
                ) : (
                  <><Send size={12} /> Resend verification code</>
                )}
              </button>
              <p className="text-[10px] text-[var(--text-tertiary)]">Code expires in 10 minutes</p>
              <button
                type="button"
                onClick={() => changeMode('login')}
                className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-semibold"
              >
                Back to Login
              </button>
            </div>
          </form>
        )}

        {/* FORGOT PASSWORD */}
        {mode === 'forgot' && (
          <form onSubmit={handleForgotPassword} className="flex flex-col gap-4 animate-fadeIn">
            <div className="flex flex-col gap-1.5">
              <label className="label">Email Address</label>
              <div className="relative">
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@gmail.com"
                  className="input-field input-field-icon"
                />
                <Mail size={16} className="absolute left-3.5 top-3.5 text-[var(--text-tertiary)]" />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full py-3 rounded-xl"
            >
              {loading && <RefreshCw className="animate-spin" size={14} />}
              <span>{loading ? 'Sending reset code...' : 'Request Password Reset'}</span>
            </button>

            <div className="text-center mt-2">
              <span className="text-xs text-[var(--text-muted)]">
                Remember your password?{' '}
                <button
                  type="button"
                  onClick={() => changeMode('login')}
                  className="text-[var(--accent)] hover:underline font-semibold"
                >
                  Back to Login
                </button>
              </span>
            </div>
          </form>
        )}

        {/* RESET PASSWORD */}
        {mode === 'reset' && (
          <form onSubmit={handleResetPassword} className="flex flex-col gap-4 animate-fadeIn">
            <div className="flex flex-col gap-1.5">
              <label className="label text-center font-mono">
                Enter Password Reset Code
              </label>
              <p className="text-[10px] text-[var(--text-tertiary)] text-center">
                Sent to <span className="text-[var(--text-primary)] font-semibold">{email}</span>
              </p>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                maxLength={6}
                value={otpCode}
                onChange={(e) => {
                  const val = e.target.value.replace(/\D/g, '').slice(0, 6);
                  setOtpCode(val);
                  if (val.length === 6) {
                    setTimeout(() => {
                      const form = e.target.closest('form');
                      if (form) form.requestSubmit();
                    }, 100);
                  }
                }}
                placeholder="123456"
                className="input-field text-center tracking-[0.5em] font-mono font-bold"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="label">New Password (Min. 6 chars)</label>
              <div className="relative">
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••"
                  className="input-field input-field-icon"
                />
                <Lock size={16} className="absolute left-3.5 top-3.5 text-[var(--text-tertiary)]" />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || otpCode.length !== 6}
              className="btn-primary w-full py-3 rounded-xl"
            >
              {loading && <RefreshCw className="animate-spin" size={14} />}
              <span>{loading ? 'Resetting password...' : 'Verify & Reset Password'}</span>
            </button>

            <div className="text-center mt-2">
              <span className="text-xs text-[var(--text-muted)]">
                <button
                  type="button"
                  onClick={() => changeMode('login')}
                  className="text-[var(--accent)] hover:underline font-semibold"
                >
                  Back to Login
                </button>
              </span>
            </div>
          </form>
        )}

        <div className="flex items-center gap-4 my-1">
          <div className="flex-1 h-px bg-[var(--border-default)]" />
          <span className="text-xs text-[var(--text-tertiary)] font-bold uppercase tracking-wider">or</span>
          <div className="flex-1 h-px bg-[var(--border-default)]" />
        </div>

        <button
          onClick={handleGuest}
          className="btn-secondary w-full py-3 rounded-xl"
        >
          👤 Continue as Guest
        </button>
        <div className="text-[10px] text-[var(--text-tertiary)] text-center leading-relaxed font-semibold">
          History and dashboards are disabled in guest mode.
        </div>
      </div>
    </div>
  );
}
