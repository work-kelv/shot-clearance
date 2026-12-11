import { PALETTES, type DisplaySettings, type PaletteId } from './heatmapColors';
import { Popover, Segmented, Toggle } from './ui';

/** ⚙ View settings: how the heatmap and overlays look (not what they say). */
export function DisplayMenu({ display, onDisplay }: { display: DisplaySettings; onDisplay: (p: Partial<DisplaySettings>) => void }) {
  return (
    <Popover
      label="View settings"
      align="right"
      button={
        <span className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-white/15 px-2.5 py-1 text-xs text-slate-200 hover:bg-white/10 lg:min-h-0">
          <span aria-hidden>⚙</span> View
        </span>
      }
    >
      <div className="flex flex-col gap-2.5 text-left">
        <Segmented
          label="Colours"
          value={display.palette}
          options={(Object.keys(PALETTES) as PaletteId[]).map((id) => ({ id, label: PALETTES[id].label }))}
          onChange={(palette) => onDisplay({ palette })}
        />
        <p className="-mt-1 text-[11px] leading-snug text-slate-500">{PALETTES[display.palette].note}</p>
        <div className="grid grid-cols-2 gap-2">
          <Segmented
            label="Shading"
            value={display.shading}
            options={[
              { id: 'banded', label: 'Bands' },
              { id: 'smooth', label: 'Smooth' },
            ]}
            onChange={(shading) => onDisplay({ shading })}
          />
          <Segmented
            label="Scale"
            value={display.stretch ? 'stretch' : 'fixed'}
            options={[
              { id: 'fixed', label: '0–100' },
              { id: 'stretch', label: 'Fit' },
            ]}
            onChange={(v) => onDisplay({ stretch: v === 'stretch' })}
          />
        </div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
          <Toggle checked={display.zoomCourt} onChange={(zoomCourt) => onDisplay({ zoomCourt })}>Zoom to court</Toggle>
          <Toggle checked={display.showShotPath} onChange={(showShotPath) => onDisplay({ showShotPath })}>Shot path</Toggle>
          <Toggle checked={display.showAngles} onChange={(showAngles) => onDisplay({ showAngles })}>Geometry</Toggle>
          <Toggle checked={display.showScores} onChange={(showScores) => onDisplay({ showScores })}>Cell scores</Toggle>
          <Toggle checked={display.showGrid} onChange={(showGrid) => onDisplay({ showGrid })}>Grid lines</Toggle>
        </div>
        <p className="text-[11px] leading-snug text-slate-500">Geometry adds the reply cone, shot angles and net heights.</p>
      </div>
    </Popover>
  );
}
