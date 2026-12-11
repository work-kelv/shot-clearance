/** First visit: three steps on how a point works (move, hit, recover). Reopened from the header's "?" button. */
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

const STEPS = [
  {
    title: '1 · Move',
    body: 'Their ball comes with its path drawn: the bounce, then rising, top and dropping. Drag or tap YOU to where you want to meet it.',
    art: 'move',
  },
  {
    title: '2 · Hit',
    body: 'Tap a target zone on their side. Every ball gets one grade: Go, Risky or Avoid. The zone numbers are the 7 attack spots.',
    art: 'hit',
  },
  {
    title: '3 · Recover',
    body: 'Drag YOU back before they hit. When the point ends, Review replays every decision with what it cost.',
    art: 'recover',
  },
] as const;

export function Onboarding({ open, onClose, onStart }: { open: boolean; onClose: () => void; onStart: () => void }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (open) setI(0);
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  const st = STEPS[i]!;
  const last = i === STEPS.length - 1;
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/65 p-3 sm:items-center" role="dialog" aria-modal="true" aria-label="How a point works">
      <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[var(--panel-bg,#0f1c18)] p-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-lime-200/90">How a point works</span>
          <button type="button" onClick={onClose} className="text-xs text-slate-400 hover:text-white">
            Skip
          </button>
        </div>
        <StepArt kind={st.art} />
        <h2 className="text-lg font-semibold text-white">{st.title}</h2>
        <p className="mt-1 text-sm leading-relaxed text-slate-300">{st.body}</p>
        <div className="mt-4 flex items-center gap-2">
          <div className="flex flex-1 gap-1.5" aria-hidden>
            {STEPS.map((_, k) => (
              <span key={k} className={`h-1.5 w-6 rounded-full ${k === i ? 'bg-lime-300' : 'bg-white/15'}`} />
            ))}
          </div>
          {i > 0 && (
            <button type="button" onClick={() => setI(i - 1)} className="rounded-lg border border-white/20 px-3 py-2 text-sm text-slate-200">
              Back
            </button>
          )}
          <button
            type="button"
            onClick={() => (last ? onStart() : setI(i + 1))}
            className="rounded-lg bg-lime-300 px-4 py-2 text-sm font-semibold text-[var(--on-accent,#0b1411)]"
          >
            {last ? 'Start training ▸' : 'Next ▸'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** A tiny half-court sketch for each step. */
function StepArt({ kind }: { kind: 'move' | 'hit' | 'recover' }) {
  return (
    <svg viewBox="0 0 200 110" className="my-3 w-full rounded-lg bg-sky-500/80" aria-hidden>
      <rect x="40" y="8" width="120" height="94" fill="#3b82c4" stroke="#fff" strokeWidth="1.5" />
      <line x1="40" y1="55" x2="160" y2="55" stroke="#fff" strokeWidth="2.5" />
      <line x1="100" y1="30" x2="100" y2="80" stroke="#fff" strokeWidth="1" />
      <line x1="40" y1="30" x2="160" y2="30" stroke="#fff" strokeWidth="1" />
      <line x1="40" y1="80" x2="160" y2="80" stroke="#fff" strokeWidth="1" />
      {kind === 'move' && (
        <>
          <path d="M 80 12 Q 110 40 120 70 Q 124 82 128 96" fill="none" stroke="#fde047" strokeWidth="2" strokeDasharray="4 3" />
          <circle cx="120" cy="70" r="4" fill="none" stroke="#fde047" strokeWidth="2" />
          <circle cx="104" cy="98" r="7" fill="#d9f99d" stroke="#0f2a22" strokeWidth="2" />
          <path d="M 110 96 L 124 90" stroke="#fff" strokeWidth="2" markerEnd="url(#a)" />
        </>
      )}
      {kind === 'hit' && (
        <>
          <rect x="44" y="12" width="36" height="16" fill="#0aac23" opacity="0.85" />
          <rect x="82" y="12" width="36" height="16" fill="#fbb315" opacity="0.85" />
          <rect x="120" y="12" width="36" height="16" fill="#dc3c3d" opacity="0.85" />
          <text x="62" y="24" textAnchor="middle" fontSize="9" fontWeight="700" fill="#fff">GO</text>
          <text x="100" y="24" textAnchor="middle" fontSize="9" fontWeight="700" fill="#111">RISKY</text>
          <text x="138" y="24" textAnchor="middle" fontSize="9" fontWeight="700" fill="#fff">AVOID</text>
          <circle cx="120" cy="90" r="7" fill="#d9f99d" stroke="#0f2a22" strokeWidth="2" />
          <path d="M 118 84 L 66 30" stroke="#fde047" strokeWidth="2" strokeDasharray="4 3" />
        </>
      )}
      {kind === 'recover' && (
        <>
          <circle cx="100" cy="96" r="20" fill="rgba(56,189,248,0.25)" stroke="#38bdf8" strokeWidth="1.5" />
          <circle cx="128" cy="96" r="7" fill="#d9f99d" stroke="#0f2a22" strokeWidth="2" opacity="0.5" />
          <circle cx="102" cy="98" r="7" fill="#d9f99d" stroke="#0f2a22" strokeWidth="2" />
          <path d="M 120 96 L 110 97" stroke="#fff" strokeWidth="2" />
        </>
      )}
      <defs>
        <marker id="a" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="5" markerHeight="5" orient="auto">
          <path d="M0 0 L6 3 L0 6 z" fill="#fff" />
        </marker>
      </defs>
    </svg>
  );
}
