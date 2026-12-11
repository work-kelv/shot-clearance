import { useEffect, useState } from 'react';
import { applyTheme, savedTheme, type SlamTheme } from './components/slamThemes';
import { APP_VIEWS, DEFAULT_PROFILES, TRAIN_SKILLS, type AppView, type Detail, type ProfiledRole, type Profiles, type TrainSkill } from './appTypes';
import { Header, MobileNav } from './components/Header';
import { DEFAULT_DISPLAY, type DisplaySettings } from './components/heatmapColors';
import { PlayView } from './components/rally/PlayView';
import { SandboxView } from './components/SandboxView';
import { LogView } from './components/LogView';
import { TrainView } from './components/TrainView';
import { TodayView } from './components/TodayView';
import { Onboarding } from './components/Onboarding';
import { BACKHAND_LABEL, DEFAULT_PROFILE, GRIP_ORDER, type PlayerProfile } from './engine/shotModels';
import { ARCHETYPE_ORDER, type Archetype } from './engine/rally/archetypes';
import { PALETTES, type PaletteId } from './components/heatmapColors';
import { bool, oneOf, shape, usePersistentState } from './components/persist';

const parseProfile = shape<PlayerProfile>(DEFAULT_PROFILE, {
  hand: oneOf(['right', 'left'] as const),
  forehandGrip: oneOf(GRIP_ORDER),
  backhand: oneOf(Object.keys(BACKHAND_LABEL) as PlayerProfile['backhand'][]),
});
const parseProfiles = shape<Profiles>(DEFAULT_PROFILES, { hitter: parseProfile, opponent: parseProfile, opponent2: parseProfile });
const parseDisplay = shape<DisplaySettings>(DEFAULT_DISPLAY, {
  palette: oneOf(Object.keys(PALETTES) as PaletteId[]),
  shading: oneOf(['smooth', 'banded'] as const),
  stretch: bool,
  showGrid: bool,
  showScores: bool,
  showShotPath: bool,
  showAngles: bool,
  zoomCourt: bool,
});

/** Old tab ids from shared links, mapped to the Train skill that replaced them. */
const LEGACY_SKILL: Record<string, TrainSkill> = { positioning: 'place', placement: 'place', selection: 'choice', patterns: 'patterns' };

function initialView(): AppView {
  const v = new URLSearchParams(window.location.search).get('view');
  if (v && v in LEGACY_SKILL) return 'train';
  return APP_VIEWS.find((x) => x === v) ?? 'today';
}
const initialSkill = (): TrainSkill | null => LEGACY_SKILL[new URLSearchParams(window.location.search).get('view') ?? ''] ?? null;

export default function App() {
  const [view, setView] = useState<AppView>(initialView);
  const [skill, setSkill] = usePersistentState<TrainSkill>('trainSkill', 'place', oneOf(TRAIN_SKILLS));
  useEffect(() => {
    const s = initialSkill();
    if (s) setSkill(s);
    // Once, from the link.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const train = (s: TrainSkill) => {
    setSkill(s);
    setView('train');
    window.scrollTo({ top: 0 });
  };
  // First visit: the three-step guide. Reopened from the header.
  const [onboarded, setOnboarded] = usePersistentState('onboarded', false, bool);
  const [howTo, setHowTo] = useState(false);
  const closeHowTo = () => {
    setHowTo(false);
    setOnboarded(true);
  };
  // Remembered between visits (see persist.ts); the theme and zone grid have their own keys.
  const [detail, setDetail] = usePersistentState<Detail>('detail', 'coach', oneOf(['coach', 'analyst'] as const));
  const [profiles, setProfiles] = usePersistentState<Profiles>('profiles', DEFAULT_PROFILES, parseProfiles);
  const [theme, setTheme] = useState<SlamTheme>(savedTheme);
  useEffect(() => applyTheme(theme), [theme]);
  const [archetype, setArchetype] = usePersistentState<Archetype>('archetype', 'all-court', oneOf(ARCHETYPE_ORDER));
  const [display, setDisplay] = usePersistentState<DisplaySettings>('display', DEFAULT_DISPLAY, parseDisplay);
  const updateDisplay = (patch: Partial<DisplaySettings>) => setDisplay((d) => ({ ...d, ...patch }));
  const updateProfile = (role: ProfiledRole, patch: Partial<PlayerProfile>) =>
    setProfiles((ps) => ({ ...ps, [role]: { ...ps[role], ...patch } }));

  return (
    <div className="flex min-h-full flex-col pb-[calc(4rem+env(safe-area-inset-bottom))] lg:h-full lg:pb-0">
      <Header theme={theme} onTheme={setTheme} view={view} onView={setView} detail={detail} onDetail={setDetail} display={display} onDisplay={updateDisplay} onHowTo={() => setHowTo(true)} />
      <Onboarding
        open={howTo || !onboarded}
        onClose={closeHowTo}
        onStart={() => {
          closeHowTo();
          train('place');
        }}
      />
      <div className={view === 'today' ? 'contents' : 'hidden'}>
        <TodayView onView={setView} onTrain={train} onHowTo={() => setHowTo(true)} />
      </div>
      {/* All views stay mounted so a match in progress survives switching tabs. */}
      <div className={view === 'play' ? 'contents' : 'hidden'}>
        <PlayView profiles={profiles} onProfile={updateProfile} display={display} archetype={archetype} onArchetype={setArchetype} />
      </div>
      <div className={view === 'sandbox' ? 'contents' : 'hidden'}>
        <SandboxView profiles={profiles} onProfile={updateProfile} display={display} detail={detail} archetype={archetype} onArchetype={setArchetype} />
      </div>
      <div className={view === 'train' ? 'contents' : 'hidden'}>
        <TrainView skill={skill} onSkill={setSkill} profiles={profiles} onProfile={updateProfile} display={display} archetype={archetype} onArchetype={setArchetype} />
      </div>
      <div className={view === 'log' ? 'contents' : 'hidden'}>
        <LogView onView={setView} />
      </div>
      <MobileNav view={view} onView={setView} />
    </div>
  );
}
