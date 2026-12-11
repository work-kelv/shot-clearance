import { useEffect, useState } from "react";
import {
  applyTheme,
  savedTheme,
  type SlamTheme,
} from "./components/slamThemes";
import {
  APP_VIEWS,
  DEFAULT_PROFILES,
  TRAIN_SKILLS,
  type AppView,
  type Detail,
  type ProfiledRole,
  type Profiles,
  type TrainSkill,
} from "./appTypes";
import { Header, MobileNav } from "./components/Header";
import {
  DEFAULT_DISPLAY,
  type DisplaySettings,
} from "./components/heatmapColors";
import { PlayView } from "./components/rally/PlayView";
import { SandboxView } from "./components/SandboxView";
import { LogView } from "./components/LogView";
import { TrainView } from "./components/TrainView";
import { TodayView } from "./components/TodayView";
import { Onboarding } from "./components/Onboarding";
import { ReturnGuide } from "./components/ReturnGuide";
import { ServePlusOne } from "./components/ServePlusOne";
import { RallyDecision } from "./components/RallyDecision";
import {
  BACKHAND_LABEL,
  DEFAULT_PROFILE,
  GRIP_ORDER,
  type PlayerProfile,
} from "./engine/shotModels";
import { ARCHETYPE_ORDER, type Archetype } from "./engine/rally/archetypes";
import { PALETTES, type PaletteId } from "./components/heatmapColors";
import { bool, oneOf, shape, usePersistentState } from "./components/persist";

const parseProfile = shape<PlayerProfile>(DEFAULT_PROFILE, {
  hand: oneOf(["right", "left"] as const),
  forehandGrip: oneOf(GRIP_ORDER),
  backhand: oneOf(Object.keys(BACKHAND_LABEL) as PlayerProfile["backhand"][]),
});
const parseProfiles = shape<Profiles>(DEFAULT_PROFILES, {
  hitter: parseProfile,
  opponent: parseProfile,
  opponent2: parseProfile,
});
const parseDisplay = shape<DisplaySettings>(DEFAULT_DISPLAY, {
  palette: oneOf(Object.keys(PALETTES) as PaletteId[]),
  shading: oneOf(["smooth", "banded"] as const),
  stretch: bool,
  showGrid: bool,
  showScores: bool,
  showShotPath: bool,
  showAngles: bool,
  zoomCourt: bool,
});

/** Learn tab pages (view id 'sandbox'): serve + 1 patterns, return positions, rally or attack, court sandbox. */
const EXPLORE = ["court", "returns", "serve1", "decide"] as const;
type Explore = (typeof EXPLORE)[number];

/** Old tab ids from shared links, mapped to the Train skill that replaced them. */
const LEGACY_SKILL: Record<string, TrainSkill> = {
  positioning: "place",
  placement: "place",
  selection: "choice",
  patterns: "patterns",
};

function initialView(): AppView {
  const v = new URLSearchParams(window.location.search).get("view");
  if (v && v in LEGACY_SKILL) return "train";
  if (v === "returns" || v === "serve1" || v === "decide") return "sandbox";
  return APP_VIEWS.find((x) => x === v) ?? "today";
}
const initialSkill = (): TrainSkill | null =>
  LEGACY_SKILL[new URLSearchParams(window.location.search).get("view") ?? ""] ??
  null;

export default function App() {
  const [view, setView] = useState<AppView>(initialView);
  // Which Learn page is open; ?view=serve1 / returns / decide deep-link to one.
  const [explore, setExplore] = usePersistentState<Explore>(
    "explore",
    "serve1",
    oneOf(EXPLORE),
  );
  useEffect(() => {
    const v = new URLSearchParams(window.location.search).get("view");
    if (v === "returns" || v === "serve1" || v === "decide") setExplore(v);
    // Once, from the link.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const openExplore = (to: Explore) => {
    setExplore(to);
    setView("sandbox");
    window.scrollTo({ top: 0 });
  };
  const [skill, setSkill] = usePersistentState<TrainSkill>(
    "trainSkill",
    "place",
    oneOf(TRAIN_SKILLS),
  );
  useEffect(() => {
    const s = initialSkill();
    if (s) setSkill(s);
    // Once, from the link.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const train = (s: TrainSkill) => {
    setSkill(s);
    setView("train");
    window.scrollTo({ top: 0 });
  };
  // First visit: the three-step guide. Reopened from the header.
  const [onboarded, setOnboarded] = usePersistentState(
    "onboarded",
    false,
    bool,
  );
  const [howTo, setHowTo] = useState(false);
  const closeHowTo = () => {
    setHowTo(false);
    setOnboarded(true);
  };
  // Remembered between visits (see persist.ts); the theme and zone grid have their own keys.
  const [detail, setDetail] = usePersistentState<Detail>(
    "detail",
    "coach",
    oneOf(["coach", "analyst"] as const),
  );
  const [profiles, setProfiles] = usePersistentState<Profiles>(
    "profiles",
    DEFAULT_PROFILES,
    parseProfiles,
  );
  const [theme, setTheme] = useState<SlamTheme>(savedTheme);
  useEffect(() => applyTheme(theme), [theme]);
  const [archetype, setArchetype] = usePersistentState<Archetype>(
    "archetype",
    "all-court",
    oneOf(ARCHETYPE_ORDER),
  );
  const [display, setDisplay] = usePersistentState<DisplaySettings>(
    "display",
    DEFAULT_DISPLAY,
    parseDisplay,
  );
  const updateDisplay = (patch: Partial<DisplaySettings>) =>
    setDisplay((d) => ({ ...d, ...patch }));
  const updateProfile = (role: ProfiledRole, patch: Partial<PlayerProfile>) =>
    setProfiles((ps) => ({ ...ps, [role]: { ...ps[role], ...patch } }));

  return (
    <div className="flex min-h-full flex-col pb-[calc(4rem+env(safe-area-inset-bottom))] lg:h-full lg:pb-0">
      <Header
        theme={theme}
        onTheme={setTheme}
        view={view}
        onView={setView}
        detail={detail}
        onDetail={setDetail}
        display={display}
        onDisplay={updateDisplay}
        onHowTo={() => setHowTo(true)}
      />
      <Onboarding
        open={howTo || !onboarded}
        onClose={closeHowTo}
        onStart={() => {
          closeHowTo();
          train("place");
        }}
      />
      <div className={view === "today" ? "contents" : "hidden"}>
        <TodayView
          onView={setView}
          onTrain={train}
          onHowTo={() => setHowTo(true)}
          onLearn={openExplore}
        />
      </div>
      {/* All views stay mounted so a match in progress survives switching tabs. */}
      <div className={view === "play" ? "contents" : "hidden"}>
        <PlayView
          profiles={profiles}
          onProfile={updateProfile}
          display={display}
          archetype={archetype}
          onArchetype={setArchetype}
        />
      </div>
      <div className={view === "sandbox" ? "contents" : "hidden"}>
        <div className="flex min-h-0 flex-1 flex-col">
          <div
            role="tablist"
            aria-label="Learn"
            className="flex gap-1.5 overflow-x-auto px-3 pt-3 sm:px-4"
          >
            {(
              [
                ["serve1", "Serve + 1"],
                ["returns", "Return positions"],
                ["decide", "Rally or attack"],
                ["court", "Court sandbox"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={explore === id}
                onClick={() => setExplore(id)}
                className={`shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-medium ${
                  explore === id
                    ? "border-lime-300 bg-lime-300 text-[var(--on-accent,#0b1411)]"
                    : "border-white/15 text-slate-300 hover:bg-white/10"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div
            className={
              explore === "court" ? "flex min-h-0 flex-1 flex-col" : "hidden"
            }
          >
            <SandboxView
              profiles={profiles}
              onProfile={updateProfile}
              display={display}
              detail={detail}
              archetype={archetype}
              onArchetype={setArchetype}
            />
          </div>
          <div
            className={
              explore === "returns" ? "flex min-h-0 flex-1 flex-col" : "hidden"
            }
          >
            <ReturnGuide />
          </div>
          <div
            className={
              explore === "serve1" ? "flex min-h-0 flex-1 flex-col" : "hidden"
            }
          >
            <ServePlusOne />
          </div>
          <div
            className={
              explore === "decide" ? "flex min-h-0 flex-1 flex-col" : "hidden"
            }
          >
            <RallyDecision />
          </div>
        </div>
      </div>
      <div className={view === "train" ? "contents" : "hidden"}>
        <TrainView
          skill={skill}
          onSkill={setSkill}
          profiles={profiles}
          onProfile={updateProfile}
          display={display}
          archetype={archetype}
          onArchetype={setArchetype}
        />
      </div>
      <div className={view === "log" ? "contents" : "hidden"}>
        <LogView onView={setView} />
      </div>
      <MobileNav view={view} onView={setView} />
    </div>
  );
}
