import React, { useState, useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShoppingCart, User, Lock, AlertCircle, LogIn } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError]       = useState('');
  const [loading, setLoading]   = useState(false);

  const handleLogin = useCallback(async () => {
    if (!username.trim() || !password.trim()) {
      setError('Please enter both username and password.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await login(username.trim(), password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message || 'Login failed. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [login, navigate, username, password]);

  // Trigger login on Enter key
  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Enter' && !loading) handleLogin();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleLogin, loading]);

  return (
    <div className="min-h-screen bg-shop-bg flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        {/* Logo + Shop name */}
        <div className="flex flex-col items-center mb-8">
          <div className="w-16 h-16 rounded-2xl bg-primary-600 flex items-center justify-center shadow-lg mb-4">
            <ShoppingCart size={32} className="text-white" />
          </div>
          <h1 className="text-2xl font-bold text-shop-text">MobileShop POS</h1>
          <p className="text-sm text-shop-muted mt-1">Mobile Retail &amp; Repair Management</p>
        </div>

        {/* Card */}
        <div className="card space-y-5 shadow-2xl">
          <h2 className="text-lg font-semibold text-shop-text text-center">Sign in to continue</h2>

          {/* Error message */}
          {error && (
            <div className="flex items-start gap-2 bg-danger-600/10 border border-danger-600/30 text-danger-500 rounded-lg px-3 py-2 text-sm">
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Username */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-shop-muted uppercase tracking-wide">
              Username
            </label>
            <div className="relative">
              <User
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-shop-muted pointer-events-none"
              />
              <input
                type="text"
                className="input-field pl-9"
                placeholder="Enter username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoFocus
                autoComplete="username"
                disabled={loading}
              />
            </div>
          </div>

          {/* Password */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-shop-muted uppercase tracking-wide">
              Password
            </label>
            <div className="relative">
              <Lock
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-shop-muted pointer-events-none"
              />
              <input
                type="password"
                className="input-field pl-9"
                placeholder="Enter password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                disabled={loading}
              />
            </div>
          </div>

          {/* Login button */}
          <button
            className="btn-primary w-full justify-center py-2.5"
            onClick={handleLogin}
            disabled={loading}
          >
            {loading ? (
              <>
                <svg
                  className="animate-spin h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="none"
                >
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8v8H4z"
                  />
                </svg>
                Signing in…
              </>
            ) : (
              <>
                <LogIn size={16} />
                Sign In
              </>
            )}
          </button>

          {/* Default credentials hint */}
          <p className="text-center text-xs text-shop-muted border-t border-shop-border pt-4">
            Default:{' '}
            <span className="text-shop-text font-mono font-medium">admin</span>
            {' / '}
            <span className="text-shop-text font-mono font-medium">admin123</span>
          </p>
        </div>

        <p className="text-center text-xs text-shop-muted mt-6">
          MobileShop POS v1.0 &nbsp;·&nbsp; Offline First
        </p>
      </div>
    </div>
  );
}
