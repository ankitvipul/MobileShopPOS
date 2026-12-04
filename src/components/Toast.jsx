import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { X, CheckCircle, XCircle, AlertTriangle, Info } from 'lucide-react';

// ─── Context ─────────────────────────────────────────────────────────────────

const ToastContext = createContext(null);

// ─── Toast config ────────────────────────────────────────────────────────────

const ICONS = {
  success: <CheckCircle size={18} className="text-green-400 flex-shrink-0" />,
  error:   <XCircle    size={18} className="text-red-400   flex-shrink-0" />,
  warning: <AlertTriangle size={18} className="text-yellow-400 flex-shrink-0" />,
  info:    <Info       size={18} className="text-blue-400  flex-shrink-0" />,
};

const BG = {
  success: 'border-green-500/40  bg-green-900/30',
  error:   'border-red-500/40    bg-red-900/30',
  warning: 'border-yellow-500/40 bg-yellow-900/30',
  info:    'border-blue-500/40   bg-blue-900/30',
};

const AUTO_DISMISS_MS = 3000;
const MAX_TOASTS      = 4;

// ─── Provider ─────────────────────────────────────────────────────────────────

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const idRef = useRef(0);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const add = useCallback(
    (type, message) => {
      const id = ++idRef.current;
      setToasts((prev) => {
        const next = [{ id, type, message, entering: true }, ...prev];
        return next.slice(0, MAX_TOASTS);
      });
      // Schedule auto-dismiss
      setTimeout(() => dismiss(id), AUTO_DISMISS_MS);
      return id;
    },
    [dismiss]
  );

  const toast = {
    success: (msg) => add('success', msg),
    error:   (msg) => add('error',   msg),
    warning: (msg) => add('warning', msg),
    info:    (msg) => add('info',    msg),
  };

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <ToastContainer toasts={toasts} dismiss={dismiss} />
    </ToastContext.Provider>
  );
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}

// ─── Container ───────────────────────────────────────────────────────────────

function ToastContainer({ toasts, dismiss }) {
  if (!toasts.length) return null;
  return (
    <>
      <style>{`
        @keyframes slideInToast {
          from { transform: translateX(110%); opacity: 0; }
          to   { transform: translateX(0);    opacity: 1; }
        }
        .toast-slide { animation: slideInToast 0.25s cubic-bezier(.22,1,.36,1); }
      `}</style>
      <div className="fixed bottom-5 right-5 z-[9999] flex flex-col-reverse gap-2 w-80">
        {toasts.map((t) => (
          <ToastItem key={t.id} toast={t} onDismiss={dismiss} />
        ))}
      </div>
    </>
  );
}

// ─── Single item ──────────────────────────────────────────────────────────────

function ToastItem({ toast, onDismiss }) {
  return (
    <div
      className={`
        toast-slide flex items-start gap-3 px-4 py-3
        rounded-lg border shadow-lg backdrop-blur-sm
        ${BG[toast.type]}
      `}
      role="alert"
      aria-live="polite"
    >
      {ICONS[toast.type]}
      <span className="flex-1 text-sm text-shop-text leading-snug">
        {toast.message}
      </span>
      <button
        onClick={() => onDismiss(toast.id)}
        className="text-shop-muted hover:text-shop-text transition-colors mt-0.5"
        aria-label="Dismiss"
      >
        <X size={15} />
      </button>
    </div>
  );
}
