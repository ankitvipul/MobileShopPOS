import React, { useEffect, useCallback } from 'react';
import { X } from 'lucide-react';

const SIZE_CLASSES = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
  full: 'max-w-full mx-4',
};

export default function Modal({
  isOpen,
  onClose,
  title,
  children,
  size = 'md',
}) {
  const handleKeyDown = useCallback(
    (e) => {
      if (e.key === 'Escape') onClose();
    },
    [onClose]
  );

  useEffect(() => {
    if (!isOpen) return;
    document.addEventListener('keydown', handleKeyDown);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [isOpen, handleKeyDown]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      aria-modal="true"
      role="dialog"
      aria-labelledby="modal-title"
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm animate-fadeIn"
        onClick={onClose}
      />

      {/* Panel */}
      <div
        className={`
          relative w-full ${SIZE_CLASSES[size] || SIZE_CLASSES.md}
          bg-shop-card border border-shop-border rounded-xl shadow-2xl
          flex flex-col max-h-[90vh]
          animate-scaleIn
        `}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-shop-border flex-shrink-0">
          <h2 id="modal-title" className="text-lg font-semibold text-shop-text">
            {title}
          </h2>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-shop-muted hover:text-shop-text hover:bg-white/10 transition-colors"
            aria-label="Close modal"
          >
            <X size={20} />
          </button>
        </div>

        {/* Body — scrollable */}
        <div className="overflow-y-auto flex-1 px-6 py-4">{children}</div>
      </div>

      {/* Keyframe animations via style tag */}
      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; }
          to   { opacity: 1; }
        }
        @keyframes scaleIn {
          from { opacity: 0; transform: scale(0.95) translateY(-8px); }
          to   { opacity: 1; transform: scale(1)    translateY(0); }
        }
        .animate-fadeIn  { animation: fadeIn  0.15s ease-out; }
        .animate-scaleIn { animation: scaleIn 0.18s ease-out; }
      `}</style>
    </div>
  );
}
