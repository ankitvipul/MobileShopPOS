import React from 'react';
import { Delete, RotateCcw } from 'lucide-react';

/**
 * NumericKeypad
 * Props:
 *   onKeyPress(key: string)   – called with '0'–'9' or '.'
 *   onBackspace()             – delete last character
 *   onClear()                 – clear entire value
 */
export default function NumericKeypad({ onKeyPress, onBackspace, onClear }) {
  const btnBase =
    'flex items-center justify-center rounded-xl text-xl font-semibold ' +
    'h-14 w-full select-none transition-all duration-100 ' +
    'active:scale-95 focus:outline-none focus:ring-2 focus:ring-primary-500/60';

  const numBtn = `${btnBase} bg-shop-card border border-shop-border text-shop-text hover:bg-white/10`;
  const actBtn = `${btnBase} border`;

  const rows = [
    ['7', '8', '9'],
    ['4', '5', '6'],
    ['1', '2', '3'],
    ['.', '0', 'BS'],
  ];

  function handleClick(key) {
    if (key === 'BS')   return onBackspace?.();
    if (key === 'CLR')  return onClear?.();
    onKeyPress?.(key);
  }

  return (
    <div className="p-3 bg-shop-bg border border-shop-border rounded-2xl shadow-xl w-56">
      {/* Clear row */}
      <button
        onClick={() => onClear?.()}
        className={`${actBtn} bg-red-900/40 border-red-500/40 text-red-300 hover:bg-red-800/50 w-full mb-2 text-base`}
      >
        <RotateCcw size={16} className="mr-2" />
        Clear
      </button>

      {/* Digit rows */}
      <div className="grid gap-2">
        {rows.map((row, ri) => (
          <div key={ri} className="grid grid-cols-3 gap-2">
            {row.map((key) =>
              key === 'BS' ? (
                <button
                  key="BS"
                  onClick={() => onBackspace?.()}
                  className={`${actBtn} bg-yellow-900/40 border-yellow-500/40 text-yellow-300 hover:bg-yellow-800/50`}
                  aria-label="Backspace"
                >
                  <Delete size={20} />
                </button>
              ) : (
                <button
                  key={key}
                  onClick={() => handleClick(key)}
                  className={numBtn}
                >
                  {key}
                </button>
              )
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
