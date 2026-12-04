import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { ChevronDown, X, Search } from 'lucide-react';

/**
 * SearchableSelect
 * Props:
 *   options     {Array<{value, label}>}
 *   value       {string | number | null}
 *   onChange    {(value) => void}
 *   placeholder {string}
 *   label       {string}
 */
export default function SearchableSelect({
  options = [],
  value,
  onChange,
  placeholder = 'Select…',
  label,
}) {
  const [open,    setOpen]    = useState(false);
  const [query,   setQuery]   = useState('');
  const [cursor,  setCursor]  = useState(-1);
  const containerRef = useRef(null);
  const inputRef     = useRef(null);
  const listRef      = useRef(null);

  const selected = useMemo(
    () => options.find((o) => o.value === value) ?? null,
    [options, value]
  );

  const filtered = useMemo(() => {
    if (!query) return options;
    const q = query.toLowerCase();
    return options.filter((o) => o.label.toLowerCase().includes(q));
  }, [options, query]);

  // Reset cursor on filter change
  useEffect(() => { setCursor(-1); }, [filtered]);

  // Close on outside click
  useEffect(() => {
    function onDown(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  // Focus input when opened
  useEffect(() => {
    if (open) inputRef.current?.focus();
    else       setQuery('');
  }, [open]);

  // Scroll active item into view
  useEffect(() => {
    if (!listRef.current || cursor < 0) return;
    const el = listRef.current.children[cursor];
    el?.scrollIntoView({ block: 'nearest' });
  }, [cursor]);

  const handleKeyDown = useCallback(
    (e) => {
      if (!open) {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
          e.preventDefault();
          setOpen(true);
        }
        return;
      }
      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault();
          setCursor((c) => Math.min(c + 1, filtered.length - 1));
          break;
        case 'ArrowUp':
          e.preventDefault();
          setCursor((c) => Math.max(c - 1, 0));
          break;
        case 'Enter':
          e.preventDefault();
          if (cursor >= 0 && filtered[cursor]) {
            onChange?.(filtered[cursor].value);
            setOpen(false);
          }
          break;
        case 'Escape':
          e.preventDefault();
          setOpen(false);
          break;
        default:
          break;
      }
    },
    [open, filtered, cursor, onChange]
  );

  function select(val) {
    onChange?.(val);
    setOpen(false);
  }

  function clear(e) {
    e.stopPropagation();
    onChange?.(null);
    setOpen(false);
  }

  return (
    <div ref={containerRef} className="relative w-full">
      {label && (
        <label className="block text-sm font-medium text-shop-muted mb-1">
          {label}
        </label>
      )}

      {/* Trigger */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        onKeyDown={handleKeyDown}
        className="w-full flex items-center justify-between px-3 py-2.5 bg-shop-card border border-shop-border rounded-lg text-sm text-shop-text hover:border-primary-500/60 focus:outline-none focus:ring-2 focus:ring-primary-500/50 transition-colors"
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className={selected ? 'text-shop-text' : 'text-shop-muted'}>
          {selected ? selected.label : placeholder}
        </span>
        <div className="flex items-center gap-1">
          {selected && (
            <span
              role="button"
              onClick={clear}
              className="p-0.5 rounded hover:bg-white/10 text-shop-muted hover:text-shop-text transition-colors"
              aria-label="Clear selection"
            >
              <X size={14} />
            </span>
          )}
          <ChevronDown
            size={16}
            className={`text-shop-muted transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </div>
      </button>

      {/* Dropdown */}
      {open && (
        <div className="absolute z-50 mt-1 w-full bg-shop-card border border-shop-border rounded-lg shadow-2xl overflow-hidden animate-dropDown">
          {/* Search */}
          <div className="flex items-center gap-2 px-3 py-2 border-b border-shop-border">
            <Search size={14} className="text-shop-muted flex-shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Search…"
              className="flex-1 bg-transparent text-sm text-shop-text placeholder-shop-muted outline-none"
            />
          </div>

          {/* Options */}
          <ul
            ref={listRef}
            role="listbox"
            className="max-h-52 overflow-y-auto py-1"
          >
            {filtered.length === 0 ? (
              <li className="px-3 py-2 text-sm text-shop-muted text-center">
                No options found
              </li>
            ) : (
              filtered.map((opt, i) => (
                <li
                  key={opt.value}
                  role="option"
                  aria-selected={opt.value === value}
                  onClick={() => select(opt.value)}
                  className={`
                    px-3 py-2 text-sm cursor-pointer transition-colors
                    ${i === cursor ? 'bg-primary-600/30 text-primary-200' : 'text-shop-text hover:bg-white/10'}
                    ${opt.value === value ? 'font-medium' : ''}
                  `}
                >
                  {opt.label}
                </li>
              ))
            )}
          </ul>
        </div>
      )}

      <style>{`
        @keyframes dropDown {
          from { opacity:0; transform:translateY(-6px); }
          to   { opacity:1; transform:translateY(0); }
        }
        .animate-dropDown { animation: dropDown 0.14s ease-out; }
      `}</style>
    </div>
  );
}
