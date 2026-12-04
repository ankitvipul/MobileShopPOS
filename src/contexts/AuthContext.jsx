import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

const AuthContext = createContext(null);

// Role-based permission map
const PERMISSIONS = {
  admin: [
    'view_purchase_rates',
    'view_profit',
    'delete_invoice',
    'manage_users',
    'view_reports',
    'manage_stock',
    'create_bill',
    'manage_repairs',
    'view_ledger',
  ],
  staff: [
    'manage_stock',
    'create_bill',
    'manage_repairs',
    'view_ledger',
    // staff gets basic reports only — view_reports is intentionally omitted for full access
    // but we'll handle the nuance in hasPermission
  ],
};

async function hashPassword(password) {
  const encoder = new TextEncoder();
  const data = encoder.encode(password);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Restore session from localStorage on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem('pos_user') || localStorage.getItem('user');
      if (stored) {
        setUser(JSON.parse(stored));
      }
    } catch {
      localStorage.removeItem('pos_user');
      localStorage.removeItem('user');
    } finally {
      setLoading(false);
    }
  }, []);

  const login = useCallback(async (username, password) => {
    const passwordHash = await hashPassword(password);

    const row = await window.electronAPI.db.get(
      'SELECT id, username, role, full_name, password_hash FROM users WHERE username = ? AND is_active = 1',
      [username]
    );

    if (!row) {
      throw new Error('Invalid username or password');
    }

    if (row.password_hash !== passwordHash) {
      throw new Error('Invalid username or password');
    }

    const userData = {
      id: row.id,
      username: row.username,
      role: row.role,
      full_name: row.full_name,
    };

    localStorage.setItem('pos_user', JSON.stringify(userData));
    localStorage.setItem('user', JSON.stringify(userData));
    setUser(userData);
    return userData;
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('pos_user');
    localStorage.removeItem('user');
    setUser(null);
  }, []);

  const hasPermission = useCallback(
    (permission) => {
      if (!user) return false;
      const role = user.role;

      // Admin has all permissions
      if (role === 'admin') return true;

      // Staff gets basic report access (not full view_reports)
      if (permission === 'view_reports' && role === 'staff') {
        return 'basic'; // callers can check for truthy (access) or === 'basic'
      }

      return (PERMISSIONS[role] || []).includes(permission);
    },
    [user]
  );

  const isAdmin = user?.role === 'admin';
  const isStaff = user?.role === 'staff';

  const value = {
    user,
    loading,
    login,
    logout,
    hasPermission,
    isAdmin,
    isStaff,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

export default AuthContext;
