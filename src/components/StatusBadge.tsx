import type { ClearanceStatus } from '../engine/heatmapCalculator';
import { STATUS_STYLE } from './heatmapColors';

interface Props {
  status: ClearanceStatus;
  size?: 'sm' | 'lg';
}

export function StatusBadge({ status, size = 'sm' }: Props) {
  const s = STATUS_STYLE[status];
  const big = size === 'lg';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-semibold uppercase tracking-wide ${
        big ? 'px-3 py-1 text-sm' : 'px-2 py-0.5 text-[11px]'
      }`}
      style={{ backgroundColor: s.color, color: s.text }}
    >
      <span aria-hidden className={`inline-grid place-items-center rounded-full ${big ? 'size-4' : 'size-3.5'}`}
        style={{ border: `1.5px solid ${s.text}` }}>
        <span className={big ? 'text-[10px] leading-none' : 'text-[9px] leading-none'}>{s.icon}</span>
      </span>
      {s.label}
    </span>
  );
}
