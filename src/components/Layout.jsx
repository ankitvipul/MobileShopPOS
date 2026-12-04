import React, { useState, useEffect, useCallback } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  ShoppingCart,
  Wrench,
  BookOpen,
  BarChart3,
  Settings,
  ChevronLeft,
  ChevronRight,
  Database,
  LogOut,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useDatabase } from '../contexts/DatabaseContext';
import { getSyncConfig, startAutoSync, stopAutoSync, syncNow, subscribeSyncStatus } from '../sync/supabaseSync';

const PAGE_TITLES = {
  '/':        'Dashboard',
  '/stock':   'Stock Management',
  '/billing': 'Billing / POS',
  '/repairs': 'Repairs',
  '/ledger':  'Ledger / Khata',
  '/reports': 'Reports',
  '/settings':'Settings',
};

function Clock() {
  const [time, setTime] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <span className="font-mono text-sm text-shop-muted tabular-nums">
      {time.toLocaleTimeString('en-IN', { hour12: false })}
    </span>
  );
}

function NavItem({ to, icon: Icon, label, collapsed }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        [
          'flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors duration-150 group relative',
          isActive
            ? 'bg-primary-600/20 text-primary-400 font-medium'
            : 'text-shop-muted hover:text-shop-text hover:bg-white/5',
        ].join(' ')
      }
      title={collapsed ? label : undefined}
    >
      <Icon size={20} className="shrink-0" />
      {!collapsed && <span className="text-sm truncate">{label}</span>}
      {/* Tooltip when collapsed */}
      {collapsed && (
        <span className="absolute left-full ml-2 px-2 py-1 bg-shop-card border border-shop-border text-shop-text text-xs rounded-md shadow-lg opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap z-50">
          {label}
        </span>
      )}
    </NavLink>
  );
}

export default function Layout({ children }) {
  const { user, logout, isAdmin } = useAuth();
  const { backup } = useDatabase();
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [backingUp, setBackingUp] = useState(false);
  const [syncStatus, setSyncStatus] = useState({ state: 'idle' });
  const [syncConfigured, setSyncConfigured] = useState(false);

  useEffect(() => {
    const unsub = subscribeSyncStatus(setSyncStatus);
    getSyncConfig().then((cfg) => {
      setSyncConfigured(Boolean(cfg.url && cfg.anonKey));
      if (cfg.autoSync && cfg.url && cfg.anonKey) {
        startAutoSync(30000);
      }
    });
    return () => {
      unsub();
      stopAutoSync();
    };
  }, []);

  const handleSyncNow = useCallback(async () => {
    const res = await syncNow();
    window.dispatchEvent(new CustomEvent('pos:toast', {
      detail: {
        message: res.success
          ? `Synced (↑${res.pushed} ↓${res.pulled})`
          : `Sync failed: ${res.error}`,
        type: res.success ? 'success' : 'error',
      },
    }));
  }, []);

  const pageTitle = PAGE_TITLES[location.pathname] ?? 'MobileShop POS';

  const handleBackup = useCallback(async () => {
    setBackingUp(true);
    try {
      const folder = await backup.getFolder();
      await backup.now(folder);
      // Notify user briefly
      window.dispatchEvent(new CustomEvent('pos:toast', {
        detail: { message: 'Backup completed successfully!', type: 'success' },
      }));
    } catch (err) {
      window.dispatchEvent(new CustomEvent('pos:toast', {
        detail: { message: `Backup failed: ${err.message}`, type: 'error' },
      }));
    } finally {
      setBackingUp(false);
    }
  }, [backup]);

  const handleLogout = useCallback(() => {
    logout();
    navigate('/');
  }, [logout, navigate]);

  const navItems = [
    { to: '/',        icon: LayoutDashboard, label: 'Dashboard'  },
    { to: '/stock',   icon: Package,         label: 'Stock'       },
    { to: '/billing', icon: ShoppingCart,    label: 'Billing / POS' },
    { to: '/repairs', icon: Wrench,          label: 'Repairs'     },
    { to: '/ledger',  icon: BookOpen,        label: 'Ledger / Khata' },
    ...(isAdmin ? [
      { to: '/reports',  icon: BarChart3, label: 'Reports'  },
      { to: '/settings', icon: Settings,  label: 'Settings' },
    ] : []),
  ];

  return (
    <div className="flex h-screen bg-shop-bg overflow-hidden">
      {/* ── Sidebar ───────────────────────────────────────────────────── */}
      <aside
        className={[
          'flex flex-col bg-shop-card border-r border-shop-border shrink-0 transition-all duration-200',
          collapsed ? 'w-16' : 'w-[220px]',
        ].join(' ')}
      >
        {/* Logo / Brand */}
        <div className="flex items-center gap-2 px-3 py-4 border-b border-shop-border min-h-[56px]">
          <div className="w-8 h-8 rounded-lg bg-primary-600 flex items-center justify-center shrink-0">
            <ShoppingCart size={16} className="text-white" />
          </div>
          {!collapsed && (
            <span className="font-semibold text-shop-text text-sm truncate">
              MobileShop POS
            </span>
          )}
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-2 py-3 space-y-0.5 overflow-y-auto">
          {navItems.map((item) => (
            <NavItem key={item.to} {...item} collapsed={collapsed} />
          ))}
        </nav>

        {/* Keyboard shortcut hints */}
        {!collapsed && (
          <div className="px-3 py-2 border-t border-shop-border space-y-1">
            <p className="text-xs text-shop-muted font-medium mb-1">Shortcuts</p>
            <div className="flex items-center gap-2 text-xs text-shop-muted">
              <kbd className="kbd">F2</kbd><span>New Bill</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-shop-muted">
              <kbd className="kbd">F5</kbd><span>Repairs</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-shop-muted">
              <kbd className="kbd">F6</kbd><span>Stock</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-shop-muted">
              <kbd className="kbd">Esc</kbd><span>Close modal</span>
            </div>
          </div>
        )}

        {/* Collapse toggle */}
        <button
          onClick={() => setCollapsed((c) => !c)}
          className="flex items-center justify-center py-3 border-t border-shop-border text-shop-muted hover:text-shop-text hover:bg-white/5 transition-colors"
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
        </button>
      </aside>

      {/* ── Main area ─────────────────────────────────────────────────── */}
      <div className="flex flex-col flex-1 min-w-0">
        {/* Top header */}
        <header className="flex items-center justify-between px-4 h-14 bg-shop-card border-b border-shop-border shrink-0">
          {/* Page title */}
          <h1 className="text-base font-semibold text-shop-text">{pageTitle}</h1>

          {/* Right side */}
          <div className="flex items-center gap-3">
            <Clock />

            {/* Sync button (when Supabase configured) */}
            {syncConfigured && (
              <button
                onClick={handleSyncNow}
                disabled={syncStatus.state === 'syncing'}
                className="btn-secondary text-xs px-3 py-1.5 gap-1.5"
                title={syncStatus.lastSync ? `Last sync: ${syncStatus.lastSync}` : 'Sync with Supabase'}
              >
                <RefreshCw size={14} className={syncStatus.state === 'syncing' ? 'animate-spin' : ''} />
                <span className="hidden sm:inline">
                  {syncStatus.state === 'syncing' ? 'Syncing…' : 'Sync'}
                </span>
              </button>
            )}

            {/* Backup button */}
            <button
              onClick={handleBackup}
              disabled={backingUp}
              className="btn-secondary text-xs px-3 py-1.5 gap-1.5"
              title="Backup database"
            >
              <Database size={14} />
              <span className="hidden sm:inline">{backingUp ? 'Backing up…' : 'Backup'}</span>
            </button>

            {/* User info */}
            <div className="flex items-center gap-2 pl-3 border-l border-shop-border">
              <div className="text-right hidden sm:block">
                <p className="text-sm font-medium text-shop-text leading-none">
                  {user?.full_name || user?.username}
                </p>
                <span
                  className={[
                    'badge mt-0.5 inline-block',
                    user?.role === 'admin'
                      ? 'bg-primary-600/20 text-primary-400'
                      : 'bg-success-600/20 text-success-500',
                  ].join(' ')}
                >
                  {user?.role}
                </span>
              </div>
              <button
                onClick={handleLogout}
                className="p-1.5 rounded-lg text-shop-muted hover:text-danger-500 hover:bg-danger-600/10 transition-colors"
                title="Logout"
              >
                <LogOut size={16} />
              </button>
            </div>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto p-4">
          {children}
        </main>
      </div>
    </div>
  );
}
