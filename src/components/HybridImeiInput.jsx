import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Barcode, CheckCircle2, AlertTriangle, XCircle, ShieldCheck } from 'lucide-react';
import { validateIMEI } from '../utils/imeiValidator';

// Simple Web Audio API scan confirmation beep (880Hz, 80ms)
function playScannerBeep() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.08);
  } catch (e) {
    // Audio context may be restricted before user interaction
  }
}

export default function HybridImeiInput({
  value = '',
  onChange,
  onScanComplete,
  label = 'IMEI 1 (Primary)',
  placeholder = 'Scan 2D Barcode with USB Scanner or type 15-digit IMEI...',
  required = true,
  excludeId = null,
  autoFocus = false,
  className = '',
}) {
  const inputRef = useRef(null);
  const [duplicateInfo, setDuplicateInfo] = useState(null);
  const [checkingDuplicate, setCheckingDuplicate] = useState(false);
  const [lastScanTime, setLastScanTime] = useState(0);

  const cleanVal = (value || '').replace(/\D/g, '').slice(0, 15);
  const validation = validateIMEI(cleanVal);

  // Check duplicate in SQLite database
  const checkDuplicateInDb = useCallback(async (imeiToCheck) => {
    if (!imeiToCheck || imeiToCheck.length !== 15 || !window.electronAPI?.db) {
      setDuplicateInfo(null);
      return;
    }

    setCheckingDuplicate(true);
    try {
      let query = `
        SELECT id, brand, model, status, imei1, imei2 
        FROM imei_inventory 
        WHERE (imei1 = ? OR imei2 = ?)
      `;
      const params = [imeiToCheck, imeiToCheck];
      if (excludeId) {
        query += ` AND id != ?`;
        params.push(excludeId);
      }

      const existing = await window.electronAPI.db.get(query, params);
      if (existing) {
        setDuplicateInfo({
          isDuplicate: true,
          device: `${existing.brand} ${existing.model}`,
          status: existing.status,
          id: existing.id,
        });
      } else {
        setDuplicateInfo(null);
      }
    } catch (err) {
      console.error('Error checking IMEI duplicate:', err);
      setDuplicateInfo(null);
    } finally {
      setCheckingDuplicate(false);
    }
  }, [excludeId]);

  useEffect(() => {
    if (cleanVal.length === 15 && validation.valid) {
      const timer = setTimeout(() => {
        checkDuplicateInDb(cleanVal);
      }, 200);
      return () => clearTimeout(timer);
    } else {
      setDuplicateInfo(null);
    }
  }, [cleanVal, validation.valid, checkDuplicateInDb]);

  useEffect(() => {
    if (autoFocus && inputRef.current) {
      inputRef.current.focus();
    }
  }, [autoFocus]);

  const handleInputChange = (e) => {
    const raw = e.target.value;
    // Strip everything except numeric digits, limit to 15 digits
    const digitsOnly = raw.replace(/\D/g, '').slice(0, 15);
    const valResult = validateIMEI(digitsOnly);
    if (onChange) {
      onChange(digitsOnly, valResult);
    }
  };

  // Intercept USB Barcode scanner input (which ends with Enter / Carriage Return)
  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault(); // Stop form submission
      const now = Date.now();
      setLastScanTime(now);

      const digitsOnly = (e.target.value || '').replace(/\D/g, '').slice(0, 15);
      const valResult = validateIMEI(digitsOnly);

      if (valResult.valid) {
        playScannerBeep();
        checkDuplicateInDb(digitsOnly);
        if (onScanComplete) {
          onScanComplete(digitsOnly);
        }
      }
    }
  };

  const isComplete = cleanVal.length === 15;
  const isDuplicate = duplicateInfo?.isDuplicate;
  const hasError = (isComplete && !validation.valid) || isDuplicate || (cleanVal.length > 0 && cleanVal.length < 15);

  return (
    <div className={`space-y-1.5 ${className}`}>
      <div className="flex items-center justify-between">
        <label className="text-xs font-semibold text-shop-text flex items-center gap-1.5">
          <Barcode size={15} className="text-primary-400" />
          {label}
          {required && <span className="text-red-400">*</span>}
        </label>
        <span className={`text-[11px] font-mono px-1.5 py-0.5 rounded ${
          isComplete
            ? (validation.valid && !isDuplicate ? 'bg-green-500/20 text-green-300' : 'bg-red-500/20 text-red-300')
            : 'bg-shop-border text-shop-muted'
        }`}>
          {cleanVal.length} / 15 digits
        </span>
      </div>

      <div className="relative">
        <input
          ref={inputRef}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          spellCheck="false"
          value={cleanVal}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className={`input-field pr-10 font-mono tracking-wider text-sm transition-all ${
            isComplete && validation.valid && !isDuplicate
              ? 'border-green-500 focus:border-green-500 focus:ring-green-500/30'
              : hasError
              ? 'border-red-500 focus:border-red-500 focus:ring-red-500/30 bg-red-950/10'
              : ''
          }`}
        />

        <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none flex items-center gap-1">
          {checkingDuplicate ? (
            <div className="w-4 h-4 border-2 border-primary-400 border-t-transparent rounded-full animate-spin" />
          ) : isComplete && validation.valid && !isDuplicate ? (
            <ShieldCheck size={18} className="text-green-400" />
          ) : hasError ? (
            <XCircle size={18} className="text-red-400" />
          ) : (
            <Barcode size={18} className="text-shop-muted" />
          )}
        </div>
      </div>

      {/* Validation & Duplicate Warnings */}
      {isDuplicate && (
        <div className="flex items-center gap-1.5 text-xs text-red-400 bg-red-950/40 border border-red-500/30 px-2.5 py-1.5 rounded-lg">
          <AlertTriangle size={14} className="shrink-0 text-red-400" />
          <span>
            <strong>Duplicate IMEI!</strong> Already assigned to <strong>{duplicateInfo.device}</strong> (Status: <span className="uppercase font-semibold">{duplicateInfo.status}</span>).
          </span>
        </div>
      )}

      {!isDuplicate && cleanVal.length > 0 && cleanVal.length < 15 && (
        <p className="text-[11px] text-yellow-400 flex items-center gap-1">
          <AlertTriangle size={12} />
          Needs {15 - cleanVal.length} more digit{15 - cleanVal.length > 1 ? 's' : ''} for valid 15-digit IMEI
        </p>
      )}

      {!isDuplicate && isComplete && !validation.valid && (
        <div className="flex items-center gap-1.5 text-xs text-red-400 bg-red-950/30 border border-red-500/30 px-2.5 py-1 rounded">
          <XCircle size={13} className="shrink-0" />
          <span>{validation.error}</span>
        </div>
      )}

      {!isDuplicate && isComplete && validation.valid && (
        <div className="flex items-center gap-1.5 text-xs text-green-400 bg-green-950/30 border border-green-500/30 px-2.5 py-1 rounded">
          <CheckCircle2 size={13} className="shrink-0" />
          <span>Valid 15-Digit IMEI (Luhn Algorithm Verified)</span>
        </div>
      )}
    </div>
  );
}
