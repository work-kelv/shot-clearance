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
  /** Reopen the three-step guide. */
  onHowTo: () => void;
}

const TABS = [
  ['today', 'Today', 'Today'],
  ['sandbox', 'Explore', 'Explore'],
  ['train', 'Train', 'Train'],
  ['play', 'Match', 'Match'],
  ['log', 'Progress', 'Progress'],
] as const satisfies readonly (readonly [AppView, string, string])[];

/** Tab icons for the phone tab bar (24-unit boxes, stroked). */
const ICON: Record<AppView, string> = {
  today: 'M3 11l9-7 9 7M5 9.5V20h14V9.5M10 20v-5h4v5',
  sandbox: 'M4 3h16v18H4zM4 12h16M8 7.5h8M9 16.5h6',
  train: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM12 11.2v1.6',
  play: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM5.6 5.6c3.2 3 3.2 9.8 0 12.8M18.4 5.6c-3.2 3-3.2 9.8 0 12.8',
  log: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
};

/** Phone navigation: a fixed tab bar along the bottom, in thumb reach. */
export function MobileNav({ view, onView }: { view: AppView; onView: (v: AppView) => void }) {
  return (
    <nav
      aria-label="Mode"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[var(--panel-bg,#0f1c18)]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
    >
      <div role="tablist" className="mx-auto grid max-w-xl grid-cols-5">
        {TABS.map(([id, , short]) => {
          const on = view === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => {
                onView(id);
                window.scrollTo({ top: 0 });
              }}
              className={`flex h-14 flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium ${on ? 'text-lime-300' : 'text-slate-400'}`}
            >
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d={ICON[id]} />
              </svg>
              {short}
              <span className={`mt-0.5 h-0.5 w-5 rounded-full ${on ? 'bg-lime-300' : 'bg-transparent'}`} />
            </button>
          );
        })}
      </div>
    </nav>
  );
}

export function Header({ theme, onTheme, view, onView, detail, onDetail, display, onDisplay, onHowTo }: Props) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-white/10 px-3 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] sm:px-5 sm:py-2.5">
      <div className="flex min-w-0 max-w-full flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="text-lg font-bold tracking-tight text-white sm:text-xl">
          Shot<span className="text-lime-300">Clearance</span>
        </h1>
        <nav role="tablist" aria-label="Mode" className="hidden max-w-full gap-1 overflow-x-auto rounded-lg bg-black/30 p-1 lg:flex">
          {TABS.map(([id, label]) => (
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
                ['coach', 'Coach'],
                ['analyst', 'Analyst'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={detail === id}
                onClick={() => onDetail(id)}
                className={`rounded-md px-3 py-2 font-medium lg:px-2.5 lg:py-1 ${detail === id ? 'bg-white/15 text-white' : 'text-slate-400 hover:bg-white/10'}`}
              >
                {label}
                <span className="hidden sm:inline"> view</span>
              </button>
            ))}
          </div>
        )}
        <button
          type="button"
          onClick={onHowTo}
          aria-label="How a point works"
          title="How a point works"
          className="inline-flex size-9 items-center justify-center rounded-lg border border-white/15 text-sm font-semibold text-slate-200 hover:bg-white/10 lg:size-8"
        >
          ?
        </button>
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
        <span className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1 text-sm text-slate-200 hover:bg-white/10 lg:min-h-0">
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
