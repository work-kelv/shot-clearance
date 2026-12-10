import { STATUS_THRESHOLDS, type HeatmapMode } from '../engine/heatmapCalculator';
import { BAND_STEP, legendGradient, type DisplaySettings } from './heatmapColors';
import { StatusBadge } from './StatusBadge';

interface Props {
  mode: HeatmapMode;
  display: DisplaySettings;
  scoreRange: [number, number];
}

export function HeatmapLegend({ mode, display, scoreRange }: Props) {
  const t = STATUS_THRESHOLDS[mode];
  const [lo, hi] = display.stretch ? scoreRange : [0, 100];
  // Threshold ticks sit where those scores fall on the (possibly stretched) bar.
  const pos = (v: number) => (hi > lo ? ((v - lo) / (hi - lo)) * 100 : 50);
  const ticks = [t.denied, t.cleared].filter((v) => v >= lo && v <= hi);
  const mid = Math.round((lo + hi) / 2);

  return (
    <div>
      <div className="relative h-3.5 rounded" style={{ background: legendGradient(display.palette, display.shading) }}>
        {ticks.map((v) => (
          <span key={v} className="absolute -top-1 h-5.5 w-0.5 rounded bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.6)]" style={{ left: `${pos(v)}%` }} />
        ))}
      </div>
      <div className="mt-1 flex justify-between font-mono text-[10px] text-slate-400">
        <span>{lo}</span>
        <span>{mid}</span>
        <span>{hi}</span>
      </div>
      <p className="mt-1 text-[11px] text-slate-500">
        {display.shading === 'banded' ? `Each band = ${BAND_STEP} points` : 'Continuous'}
        {display.stretch ? ` · stretched to this scenario (${lo}–${hi})` : ' · fixed 0–100 scale'}. White ticks mark the
        status thresholds.
      </p>
      <ul className="mt-2 space-y-1 text-xs text-slate-300">
        <li className="flex items-center gap-2">
          <StatusBadge status="cleared" /> score ≥ {t.cleared} and make ≥ {Math.round(t.minMakeCleared * 100)}%
        </li>
        <li className="flex items-center gap-2">
          <StatusBadge status="caution" /> in between
        </li>
        <li className="flex items-center gap-2">
          <StatusBadge status="denied" /> score &lt; {t.denied} or make &lt; {Math.round(t.minMake * 100)}%
        </li>
      </ul>
      <p className="mt-2 text-[11px] text-slate-500">S · B · A mark the best Safe, Balanced and Attack targets; the filled one is the current lens.</p>
    </div>
  );
}
