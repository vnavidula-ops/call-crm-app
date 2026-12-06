import React, { useState } from 'react';
import { PhoneCall, ShieldCheck, Mail, Lock, Download } from 'lucide-react';
import {
  auth,
  googleProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  FIREBASE_PROJECT_ID,
} from '../lib/firebase';

interface AuthScreenProps {
  pendingAccessMessage?: string | null;
  onSignedOutPending?: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  pendingAccessMessage,
  onSignedOutPending,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showEmailLogin, setShowEmailLogin] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setLoading(true);
    setError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError('Enter both email and password.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed.';
      if (msg.includes('operation-not-allowed')) {
        setError(
          `Email/Password sign-in is not yet enabled in Firebase Console for project "${FIREBASE_PROJECT_ID}". Enable Email/Password under Authentication > Sign-in method or sign in with Google.`
        );
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B1F3A] flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 p-8 shadow-sm">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-11 h-11 rounded-lg bg-[#0B1F3A] flex items-center justify-center text-white">
            <PhoneCall className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Call CRM</h1>
            <p className="text-xs text-slate-500">Private 4-Staff Operations Workspace</p>
          </div>
        </div>

        {pendingAccessMessage ? (
          <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <p className="font-semibold mb-1">Account Access Pending</p>
            <p className="text-xs leading-relaxed mb-3">{pendingAccessMessage}</p>
            {onSignedOutPending && (
              <button
                onClick={onSignedOutPending}
                className="px-3 py-1.5 text-xs font-medium bg-white border border-amber-300 rounded-md text-amber-900 hover:bg-amber-100 transition-colors"
              >
                Switch Account
              </button>
            )}
          </div>
        ) : (
          <p className="text-sm text-slate-600 mb-6 leading-relaxed">
            Sign in with your authorized team account to access calls, customers, visits, follow-ups, and reports synced with Firebase project{' '}
            <span className="font-mono text-xs text-slate-800">{FIREBASE_PROJECT_ID}</span>.
          </p>
        )}

        {error && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 leading-relaxed">
            {error}
          </div>
        )}

        <button
          type="button"
          onClick={handleGoogleLogin}
          disabled={loading}
          className="w-full flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-medium transition-colors disabled:opacity-60"
        >
          <ShieldCheck className="w-4 h-4" />
          {loading ? 'Signing in...' : 'Sign in with Google'}
        </button>

        <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
          <div className="h-px flex-1 bg-slate-200" />
          <span>or</span>
          <div className="h-px flex-1 bg-slate-200" />
        </div>

        {!showEmailLogin ? (
          <button
            type="button"
            onClick={() => setShowEmailLogin(true)}
            className="w-full px-4 py-2.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-sm font-medium transition-colors"
          >
            Sign in with Staff Email & Password
          </button>
        ) : (
          <form onSubmit={handleEmailLogin} className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Staff Email</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="staff@company.com"
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  required
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  required
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full px-4 py-2.5 rounded-lg bg-[#0B1F3A] hover:bg-[#132E54] text-white text-sm font-medium transition-colors disabled:opacity-60"
            >
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        )}

        <div className="mt-6 pt-5 border-t border-slate-100">
          <a
            href="/api/android-project.zip"
            download="CallCRM-AndroidStudio-Project.zip"
            className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 text-xs font-medium transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-[#1D4ED8]" />
            Download Android Studio Project (.zip)
          </a>
        </div>

        <p className="mt-4 text-[11px] text-slate-400 text-center">
          Protected by Firebase Authentication and role-based Firestore rules.
        </p>
      </div>
    </div>
  );
};
