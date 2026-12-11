/** Small shared UI primitives. */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  size = 'sm',
}: {
  label?: string;
  value: T;
  options: { id: T; label: ReactNode; title?: string }[];
  onChange: (v: T) => void;
  size?: 'sm' | 'md';
}) {
  return (
    <div>
      {label && <div className="mb-1 text-[11px] text-slate-400">{label}</div>}
      <div role="radiogroup" aria-label={label} className="flex gap-1 rounded-lg bg-black/30 p-1">
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={o.id === value}
            title={o.title}
            onClick={() => onChange(o.id)}
            className={`flex-1 whitespace-nowrap rounded-md px-1 font-medium transition-colors ${
              size === 'md' ? 'py-2 text-sm lg:py-1.5' : 'py-2 text-xs lg:py-1'
            } ${o.id === value ? 'bg-white/15 text-white' : 'text-slate-400 hover:bg-white/10'}`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Button that opens a small panel below it; closes on outside click or Escape. */
export function Popover({
  button,
  children,
  align = 'left',
  label,
  className = '',
}: {
  button: ReactNode;
  children: ReactNode;
  align?: 'left' | 'right';
  label: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  // Phones get a bottom sheet instead of a floating panel.
  const [sheet, setSheet] = useState(false);
  const anchorRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const WIDTH = 300;

  // Rendered in a portal with fixed positioning so scrolling panels can't clip it; kept inside the viewport.
  useLayoutEffect(() => {
    if (!open) return;
    setSheet(window.innerWidth < 640);
    const place = () => {
      const a = anchorRef.current?.getBoundingClientRect();
      if (!a) return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const w = Math.min(WIDTH, vw - 16);
      let left = align === 'right' ? a.right - w : a.left;
      left = Math.max(8, Math.min(left, vw - w - 8));
      const h = panelRef.current?.offsetHeight ?? 0;
      let top = a.bottom + 6;
      if (h && top + h > vh - 8) top = Math.max(8, a.top - h - 6);
      setPos({ left, top });
    };
    place();
    const raf = requestAnimationFrame(place);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, align]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!anchorRef.current?.contains(t) && !panelRef.current?.contains(t)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={anchorRef} className={className}>
      <button type="button" aria-expanded={open} aria-label={label} onClick={() => setOpen((o) => !o)} className="w-full">
        {button}
      </button>
      {open &&
        sheet &&
        createPortal(
          <>
            <div className="fixed inset-0 z-50 bg-black/50" aria-hidden />
            <div
              ref={panelRef}
              role="dialog"
              aria-label={label}
              className="fixed inset-x-0 bottom-0 z-50 max-h-[80svh] overflow-y-auto rounded-t-2xl border-t border-white/15 bg-[var(--panel-bg,#0f1c18)] p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl"
            >
              <div className="mb-3 flex items-center justify-between">
                <span className="mx-auto h-1 w-10 rounded-full bg-white/25" aria-hidden />
              </div>
              {children}
              <button type="button" onClick={() => setOpen(false)} className="mt-4 w-full rounded-lg border border-white/20 py-2.5 text-sm text-slate-200">
                Done
              </button>
            </div>
          </>,
          document.body,
        )}
      {open &&
        !sheet &&
        createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-label={label}
            style={{ position: 'fixed', left: pos?.left ?? -9999, top: pos?.top ?? -9999, width: `min(${WIDTH}px, calc(100vw - 16px))` }}
            className="z-50 max-h-[calc(100vh-16px)] overflow-y-auto rounded-xl border border-white/15 bg-[var(--panel-bg,#0f1c18)] p-3 shadow-2xl"
          >
            {children}
          </div>,
          document.body,
        )}
    </div>
  );
}

/** Label with an ⓘ that explains the technical term on hover / focus. */
export function Term({ children, tip }: { children: ReactNode; tip: string }) {
  return (
    <span className="inline-flex items-center gap-1">
      {children}
      <span
        tabIndex={0}
        title={tip}
        aria-label={tip}
        className="inline-grid size-3.5 cursor-help place-items-center rounded-full border border-slate-500 text-[9px] leading-none text-slate-400"
      >
        i
      </span>
    </span>
  );
}

export function Toggle({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="inline-flex min-h-8 cursor-pointer items-center gap-2 text-sm text-slate-300 lg:min-h-0 lg:gap-1.5 lg:text-xs">
      <input type="checkbox" className="size-4 lg:size-auto" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {children}
    </label>
  );
}

export function StatTile({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2">
      <div className="text-[10px] uppercase tracking-wider text-slate-400">{label}</div>
      <div className="mt-0.5 font-mono text-lg font-semibold text-white">{value}</div>
      {sub && <div className="text-[10px] text-slate-500">{sub}</div>}
    </div>
  );
}

export const pct0 = (p: number) => `${Math.round(p * 100)}%`;

/**
 * Settings sheet: a drawer on the right (desktop) or a sheet from the bottom (phones). Closes on the
 * backdrop, the Done button or Escape. Children stay mounted while closed, so their state survives.
 */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  return createPortal(
    <div className={open ? 'fixed inset-0 z-50' : 'hidden'} role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="Close settings" className="absolute inset-0 bg-black/55" onClick={onClose} />
      <div className="absolute inset-x-0 bottom-0 flex max-h-[85svh] flex-col rounded-t-2xl border border-white/15 bg-[var(--panel-bg,#0f1c18)] shadow-2xl lg:inset-y-0 lg:left-auto lg:right-0 lg:max-h-none lg:w-[380px] lg:rounded-none lg:rounded-l-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <h2 className="text-sm font-semibold text-white">{title}</h2>
          <button type="button" onClick={onClose} className="rounded-lg bg-lime-300 px-3 py-1.5 text-sm font-semibold text-[var(--on-accent,#0b1411)]">
            Done
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

/** One line above the court: what you're playing, and a button to change it. */
export function SummaryBar({ lead, items, onSetup }: { lead?: ReactNode; items: ReactNode[]; onSetup: () => void }) {
  return (
    <div className="flex w-full flex-wrap items-center gap-2">
      {lead && <div className="min-w-0 shrink-0">{lead}</div>}
      <button
        type="button"
        onClick={onSetup}
        className="flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-lg border border-white/15 bg-black/25 px-3 py-1.5 text-left text-sm text-slate-200 hover:bg-white/10 lg:min-h-9"
        aria-label="Change setup"
      >
        <span className="min-w-0 flex-1 truncate">
          {items.map((it, i) => (
            <span key={i}>
              {i > 0 && <span className="px-1.5 text-slate-500">·</span>}
              {it}
            </span>
          ))}
        </span>
        <span className="shrink-0 rounded-md bg-white/10 px-2 py-0.5 text-xs font-semibold text-white">⚙ Setup</span>
      </button>
    </div>
  );
}
