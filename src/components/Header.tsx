import type { AppView, Detail } from '../appTypes';
import { DisplayMenu } from './DisplayMenu';
import { SLAM_ORDER, SLAM_THEMES, type SlamTheme } from './slamThemes';
import { Popover } from './ui';
import type { DisplaySettings } from './heatmapColors';

interface Props {
  theme: SlamTheme;
  onTheme: (t: SlamTheme) => void;
  view: AppView;
  onView: (v: AppView) => void;
  detail: Detail;
  onDetail: (d: Detail) => void;
  display: DisplaySettings;
  onDisplay: (p: Partial<DisplaySettings>) => void;
}

export function Header({ theme, onTheme, view, onView, detail, onDetail, display, onDisplay }: Props) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-white/10 px-4 py-2.5 sm:px-5">
      <div className="flex min-w-0 max-w-full flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="text-xl font-bold tracking-tight text-white">
          Shot<span className="text-lime-300">Clearance</span>
        </h1>
        <nav role="tablist" aria-label="Mode" className="flex max-w-full gap-1 overflow-x-auto rounded-lg bg-black/30 p-1">
          {(
            [
              ['sandbox', 'Sandbox'],
              ['positioning', 'Positioning'],
              ['placement', 'Placement'],
              ['selection', 'Shot Selection'],
              ['play', 'Tactical Rally'],
              ['log', 'Session Log'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={view === id}
              onClick={() => onView(id)}
              className={`shrink-0 whitespace-nowrap rounded-md px-3 py-1 text-sm font-medium ${view === id ? 'bg-lime-300 text-[var(--on-accent,#0b1411)]' : 'text-slate-300 hover:bg-white/10'}`}
            >
              {label}
            </button>
          ))}
        </nav>
      </div>
      <div className="flex items-center gap-2">
        {view === 'sandbox' && (
          <div role="radiogroup" aria-label="Detail level" className="flex gap-1 rounded-lg bg-black/30 p-1 text-xs">
            {(
              [
                ['coach', 'Coach view'],
                ['analyst', 'Analyst view'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={detail === id}
                onClick={() => onDetail(id)}
                className={`rounded-md px-2.5 py-1 font-medium ${detail === id ? 'bg-white/15 text-white' : 'text-slate-400 hover:bg-white/10'}`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <ThemeMenu theme={theme} onTheme={onTheme} />
        <DisplayMenu display={display} onDisplay={onDisplay} />
      </div>
    </header>
  );
}

function Swatches({ colours }: { colours: readonly string[] }) {
  return (
    <span className="inline-flex overflow-hidden rounded-full border border-white/25" aria-hidden>
      {colours.map((c) => (
        <span key={c} className="h-3.5 w-2.5" style={{ background: c }} />
      ))}
    </span>
  );
}

/** Site colours: the default or one of the four Grand Slams. */
function ThemeMenu({ theme, onTheme }: { theme: SlamTheme; onTheme: (t: SlamTheme) => void }) {
  return (
    <Popover
      label="Site colours"
      button={
        <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1 text-sm text-slate-200 hover:bg-white/10">
          <Swatches colours={SLAM_THEMES[theme].swatches} />
          <span className="hidden sm:inline">{SLAM_THEMES[theme].label}</span>
        </span>
      }
    >
      <div role="radiogroup" aria-label="Site colours" className="flex flex-col gap-1">
        <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Site colours</div>
        {SLAM_ORDER.map((t) => (
          <button
            key={t}
            type="button"
            role="radio"
            aria-checked={t === theme}
            onClick={() => onTheme(t)}
            className={`flex items-center gap-2.5 rounded-md border px-2 py-1.5 text-left ${t === theme ? 'border-lime-300/60 bg-lime-300/10' : 'border-transparent hover:bg-white/5'}`}
          >
            <Swatches colours={SLAM_THEMES[t].swatches} />
            <span className="min-w-0">
              <span className="block text-sm font-medium text-white">{SLAM_THEMES[t].label}</span>
              <span className="block text-[11px] text-slate-400">{SLAM_THEMES[t].blurb}</span>
            </span>
          </button>
        ))}
        <p className="mt-1 text-[10.5px] text-slate-500">Colours inspired by each event's courts; not affiliated.</p>
      </div>
    </Popover>
  );
}
