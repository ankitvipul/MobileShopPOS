import React, { useCallback, useEffect } from 'react';
import { AlertTriangle, Trash2 } from 'lucide-react';

/**
 * ConfirmDialog
 * Props:
 *   isOpen       {boolean}
 *   onConfirm    {() => void}
 *   onCancel     {() => void}
 *   title        {string}
 *   message      {string}
 *   confirmText  {string}  default "Confirm"
 *   cancelText   {string}  default "Cancel"
 *   isDanger     {boolean} – red confirm button, warning icon
 */
export default function ConfirmDialog({
  isOpen,
  onConfirm,
  onCancel,
  title = 'Are you sure?',
  message,
  confirmText = 'Confirm',
  cancelText  = 'Cancel',
  isDanger    = false,
}) {
  const handleKey = useCallback(
    (e) => {
      if (e.key === 'Enter')  { e.preventDefault(); onConfirm?.(); }
      if (e.key === 'Escape')               onCancel?.();
    },
    [onConfirm, onCancel]
  );

  useEffect(() => {
    if (!isOpen) return;
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, handleKey]);

  if (!isOpen) return null;

  const confirmClass = isDanger
    ? 'bg-red-600 hover:bg-red-700 focus:ring-red-500 text-white'
    : 'bg-primary-600 hover:bg-primary-700 focus:ring-primary-500 text-white';

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" role="dialog" aria-modal="true">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onCancel} />

      {/* Panel */}
      <div className="relative z-10 w-full max-w-sm bg-shop-card border border-shop-border rounded-2xl shadow-2xl p-6 animate-scaleIn">
        {/* Icon */}
        <div className={`mx-auto mb-4 w-12 h-12 rounded-full flex items-center justify-center ${isDanger ? 'bg-red-900/40' : 'bg-yellow-900/40'}`}>
          {isDanger
            ? <Trash2 size={24} className="text-red-400" />
            : <AlertTriangle size={24} className="text-yellow-400" />
          }
        </div>

        <h3 className="text-lg font-semibold text-shop-text text-center mb-2">{title}</h3>
        {message && (
          <p className="text-sm text-shop-muted text-center mb-6">{message}</p>
        )}

        {/* Keyboard hint */}
        <p className="text-xs text-shop-muted text-center mb-4">
          Press <kbd className="px-1 py-0.5 rounded bg-white/10 font-mono">Enter</kbd> to confirm ·{' '}
          <kbd className="px-1 py-0.5 rounded bg-white/10 font-mono">Esc</kbd> to cancel
        </p>

        <div className="flex gap-3">
          <button
            onClick={onCancel}
            className="flex-1 px-4 py-2.5 rounded-lg border border-shop-border text-shop-muted hover:text-shop-text hover:bg-white/10 transition-colors text-sm font-medium focus:outline-none focus:ring-2 focus:ring-shop-border"
          >
            {cancelText}
          </button>
          <button
            onClick={onConfirm}
            autoFocus
            className={`flex-1 px-4 py-2.5 rounded-lg text-sm font-medium transition-colors focus:outline-none focus:ring-2 ${confirmClass}`}
          >
            {confirmText}
          </button>
        </div>
      </div>

      <style>{`
        @keyframes scaleIn {
          from { opacity:0; transform:scale(0.93) translateY(-6px); }
          to   { opacity:1; transform:scale(1)    translateY(0); }
        }
        .animate-scaleIn { animation: scaleIn 0.17s ease-out; }
      `}</style>
    </div>
  );
}
