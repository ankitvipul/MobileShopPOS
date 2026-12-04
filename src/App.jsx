import React, { useEffect } from 'react';
import { Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from './contexts/AuthContext';
import Layout from './components/Layout';

// Direct static page imports (ensures zero ChunkLoadError in offline Electron packaged apps)
import LoginPage from './pages/LoginPage';
import Dashboard from './pages/DashboardPage';
import StockPage from './pages/StockPage';
import BillingPage from './pages/BillingPage';
import RepairsPage from './pages/RepairsPage';
import LedgerPage from './pages/LedgerPage';
import ReportsPage from './pages/ReportsPage';
import SettingsPage from './pages/SettingsPage';

// Admin-only guard
function AdminRoute({ children }) {
  const { isAdmin } = useAuth();
  return isAdmin ? children : <Navigate to="/" replace />;
}

// Error boundary to prevent white screens if any subcomponent throws
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }
  componentDidCatch(error, errorInfo) {
    console.error('App ErrorBoundary caught:', error, errorInfo);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="p-8 text-center text-red-400 bg-shop-card border border-red-500/30 rounded-xl m-6">
          <h2 className="text-xl font-bold mb-2">Something went wrong</h2>
          <p className="text-sm text-shop-muted mb-4">{this.state.error?.message}</p>
          <button
            onClick={() => this.setState({ hasError: false, error: null })}
            className="btn-primary text-xs px-4 py-2"
          >
            Retry / Reload Page
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

// Spinner shown while loading auth state
function PageLoader() {
  return (
    <div className="flex items-center justify-center h-full text-shop-muted">
      <svg className="animate-spin h-8 w-8 mr-2 text-primary-500" viewBox="0 0 24 24" fill="none">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
      </svg>
      Loading…
    </div>
  );
}

export default function App() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();

  // Global keyboard shortcuts
  useEffect(() => {
    function handleKeyDown(e) {
      // Don't fire when typing in an input
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') {
        if (e.key === 'Escape') {
          window.dispatchEvent(new CustomEvent('pos:close-modal'));
        }
        return;
      }

      switch (e.key) {
        case 'F2':
          e.preventDefault();
          navigate('/billing');
          break;
        case 'F5':
          e.preventDefault();
          navigate('/repairs');
          break;
        case 'F6':
          e.preventDefault();
          navigate('/stock');
          break;
        case 'Escape':
          e.preventDefault();
          window.dispatchEvent(new CustomEvent('pos:close-modal'));
          break;
        default:
          break;
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [navigate]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen bg-shop-bg">
        <PageLoader />
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  return (
    <Layout>
      <ErrorBoundary>
        <Routes>
          <Route path="/"         element={<Dashboard />} />
          <Route path="/stock"    element={<StockPage />} />
          <Route path="/billing"  element={<BillingPage />} />
          <Route path="/repairs"  element={<RepairsPage />} />
          <Route path="/ledger"   element={<LedgerPage />} />
          <Route
            path="/reports"
            element={
              <AdminRoute>
                <ReportsPage />
              </AdminRoute>
            }
          />
          <Route
            path="/settings"
            element={
              <AdminRoute>
                <SettingsPage />
              </AdminRoute>
            }
          />
          {/* Catch-all */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </ErrorBoundary>
    </Layout>
  );
}
