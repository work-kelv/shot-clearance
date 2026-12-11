import { useEffect, useState } from 'react';
import { applyTheme, savedTheme, type SlamTheme } from './components/slamThemes';
import { APP_VIEWS, DEFAULT_PROFILES, type AppView, type Detail, type ProfiledRole, type Profiles } from './appTypes';
import { Header, MobileNav } from './components/Header';
import { DEFAULT_DISPLAY, type DisplaySettings } from './components/heatmapColors';
import { PlayView } from './components/rally/PlayView';
import { SandboxView } from './components/SandboxView';
import { LogView } from './components/LogView';
import { DrillsView } from './components/drills/DrillsView';
import type { TrainerId } from './engine/drills/tracker';
import type { PlayerProfile } from './engine/shotModels';
import type { Archetype } from './engine/rally/archetypes';

function initialView(): AppView {
  const v = new URLSearchParams(window.location.search).get('view');
  // Positioning and Placement are one tab now.
  if (v === 'positioning') return 'placement';
  return APP_VIEWS.find((x) => x === v) ?? 'sandbox';
}

export default function App() {
  const [view, setView] = useState<AppView>(initialView);
  const [detail, setDetail] = useState<Detail>('coach');
  const [profiles, setProfiles] = useState<Profiles>(DEFAULT_PROFILES);
  const [theme, setTheme] = useState<SlamTheme>(savedTheme);
  useEffect(() => applyTheme(theme), [theme]);
  const [archetype, setArchetype] = useState<Archetype>('all-court');
  const [display, setDisplay] = useState<DisplaySettings>(DEFAULT_DISPLAY);
  const updateDisplay = (patch: Partial<DisplaySettings>) => setDisplay((d) => ({ ...d, ...patch }));
  const updateProfile = (role: ProfiledRole, patch: Partial<PlayerProfile>) =>
    setProfiles((ps) => ({ ...ps, [role]: { ...ps[role], ...patch } }));

  return (
    <div className="flex min-h-full flex-col pb-[calc(4rem+env(safe-area-inset-bottom))] lg:h-full lg:pb-0">
      <Header theme={theme} onTheme={setTheme} view={view} onView={setView} detail={detail} onDetail={setDetail} display={display} onDisplay={updateDisplay} />
      {/* All views stay mounted so a match in progress survives switching tabs. */}
      <div className={view === 'play' ? 'contents' : 'hidden'}>
        <PlayView profiles={profiles} onProfile={updateProfile} display={display} archetype={archetype} onArchetype={setArchetype} />
      </div>
      <div className={view === 'sandbox' ? 'contents' : 'hidden'}>
        <SandboxView profiles={profiles} onProfile={updateProfile} display={display} detail={detail} archetype={archetype} onArchetype={setArchetype} />
      </div>
      {(['placement', 'selection'] as TrainerId[]).map((t) => (
        <div key={t} className={view === t ? 'contents' : 'hidden'}>
          <DrillsView trainer={t} profiles={profiles} onProfile={updateProfile} display={display} archetype={archetype} onArchetype={setArchetype} />
        </div>
      ))}
      <div className={view === 'log' ? 'contents' : 'hidden'}>
        <LogView />
      </div>
      <MobileNav view={view} onView={setView} />
    </div>
  );
}
