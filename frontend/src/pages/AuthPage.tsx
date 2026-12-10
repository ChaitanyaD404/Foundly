import { handleTabKeys } from '../components/keyboardTabs';
import React, { useEffect, useState } from 'react';
import { AlertCircle, ArrowRight, Lock, Mail, User } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BrandLogo } from '../components/BrandLogo';
import { useAuth } from '../context/useAuth';

export const AuthPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialMode =
    searchParams.get('mode') === 'register' ? 'register' : 'login';
  const requestedPath = searchParams.get('next') || '';
  const nextPath = /^\/(?:dashboard|report|my-reports|matches|recovery)(?:[?#][^\\]*)?$/.test(requestedPath)
    ? requestedPath : '/my-reports';

  const { user, googleOidcEnabled, facebookOauthEnabled, login, register } = useAuth();
  const navigate = useNavigate();

  const OIDC_ERROR_MESSAGES: Record<string, string> = {
    facebook_cancelled: 'Facebook sign-in was cancelled.',
    facebook_email_unverified: 'Facebook did not share an email address. Use email sign-up or allow email access in Facebook.',
    facebook_verification_failed: 'Could not verify your Facebook sign-in. Please try again.',
    google_cancelled: 'Google sign-in was cancelled.',
    invalid_oauth_state: 'Security check failed for Google sign-in. Please try again.',
    expired_oauth_state: 'Google sign-in session expired. Please try again.',
    google_email_unverified: 'Your Google account email must be verified to sign in.',
    email_exists_password_account:
      'An account with this email already exists using a password. Please sign in with your email and password.',
    google_verification_failed: 'Could not verify your Google sign-in. Please try again.',
  };

  const urlErrorCode = searchParams.get('error');
  const mode = initialMode;
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(
    urlErrorCode ? OIDC_ERROR_MESSAGES[urlErrorCode] || 'Sign-in failed.' : null
  );
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user) {
      navigate(nextPath, { replace: true });
    }
  }, [user, navigate, nextPath]);

  const switchMode = (nextMode: 'login' | 'register') => {
    setError(null);
    const params: Record<string, string> = { mode: nextMode };
    if (searchParams.get('next')) {
      params.next = searchParams.get('next')!;
    }
    setSearchParams(params);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'register') {
        await register(name, email, password);
      } else {
        await login(email, password);
      }
      navigate(nextPath, { replace: true });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to authenticate right now.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-ivory text-ink flex flex-col">
      <header className="border-b border-border bg-ivory/90 px-4 sm:px-8 h-16 flex items-center justify-between">
        <BrandLogo to="/" />
        <Link
          to="/dashboard"
          className="text-xs font-medium text-muted hover:text-ink transition-colors"
        >
          Continue to Public Demo →
        </Link>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 sm:p-8 shadow-sm">
          <div className="flex items-center justify-between gap-2 mb-6">
            <div>
              <h1 className="font-display text-xl sm:text-2xl font-semibold text-ink">
                {mode === 'register' ? 'Create account' : 'Sign in to Foundly'}
              </h1>
              <p className="mt-1 text-xs text-muted">
                {mode === 'register'
                  ? 'One member account for both lost and found reports.'
                  : 'Access your persisted private reports.'}
              </p>
            </div>
          </div>

          <div
            role="tablist" onKeyDown={handleTabKeys}
            aria-label="Authentication mode"
            className="grid grid-cols-2 rounded-xl border border-border bg-ivory p-1 mb-6"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'} tabIndex={mode === 'login' ? 0 : -1}
              onClick={() => switchMode('login')}
              className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
                mode === 'login'
                  ? 'bg-forest text-ivory'
                  : 'text-muted hover:text-ink'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'} tabIndex={mode === 'register' ? 0 : -1}
              onClick={() => switchMode('register')}
              className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
                mode === 'register'
                  ? 'bg-forest text-ivory'
                  : 'text-muted hover:text-ink'
              }`}
            >
              Create account
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs text-red-900 flex items-start gap-2"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-700" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label
                  htmlFor="auth-name"
                  className="block text-xs font-semibold text-ink mb-1.5"
                >
                  Full Name
                </label>
                <div className="relative">
                  <User className="h-4 w-4 text-muted absolute left-3.5 top-3" />
                  <input
                    id="auth-name"
                    type="text"
                    required
                    maxLength={80}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Elena Vance"
                    className="w-full rounded-xl border border-border-strong bg-ivory/40 pl-10 pr-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:bg-surface focus:border-forest outline-none transition-colors"
                  />
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-semibold text-ink mb-1.5"
              >
                Email Address
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 text-muted absolute left-3.5 top-3" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  maxLength={254}
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-border-strong bg-ivory/40 pl-10 pr-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:bg-surface focus:border-forest outline-none transition-colors"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-xs font-semibold text-ink mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 text-muted absolute left-3.5 top-3" />
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={8}
                  maxLength={128}
                  autoComplete={
                    mode === 'register' ? 'new-password' : 'current-password'
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  className="w-full rounded-xl border border-border-strong bg-ivory/40 pl-10 pr-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:bg-surface focus:border-forest outline-none transition-colors"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-forest px-5 py-3 text-sm font-medium text-ivory hover:bg-forest-hover disabled:opacity-60 transition-colors"
            >
              {submitting
                ? 'Please wait...'
                : mode === 'register'
                  ? 'Create Member Account'
                  : 'Sign in'}
              <ArrowRight className="h-4 w-4 text-lime" />
            </button>
          </form>

          {(googleOidcEnabled || facebookOauthEnabled) && (
            <div className="mt-4">
              <div className="relative flex py-2 items-center">
                <div className="flex-grow border-t border-border" />
                <span className="shrink mx-3 text-[11px] uppercase tracking-wider text-muted">
                  or
                </span>
                <div className="flex-grow border-t border-border" />
              </div>
              {googleOidcEnabled && <a
                href={`/api/auth/google/start?next=${encodeURIComponent(nextPath)}`}
                className="mt-2 w-full inline-flex items-center justify-center gap-2.5 rounded-xl border border-border-strong bg-surface px-5 py-2.5 text-sm font-medium text-ink hover:bg-ivory transition-colors"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.37 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.37 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                Continue with Google
              </a>}
              {facebookOauthEnabled && (
                <a
                  href={`/api/auth/facebook/start?next=${encodeURIComponent(nextPath)}`}
                  className="mt-2 w-full inline-flex items-center justify-center rounded-xl border border-border-strong bg-surface px-5 py-2.5 text-sm font-medium text-ink hover:bg-ivory transition-colors"
                >
                  Continue with Facebook
                </a>
              )}
            </div>
          )}

          <p className="mt-5 pt-4 border-t border-border text-[11px] leading-relaxed text-muted">
            Your session uses an HttpOnly cookie stored as a hashed opaque token
            in local SQLite. Public demo matches remain separate from your
            private reports.
          </p>
        </div>
      </main>
    </div>
  );
};
