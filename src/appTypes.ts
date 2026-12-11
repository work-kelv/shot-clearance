import type { CourtFormat, PlayerRole, Vec2 } from './engine/courtGeometry';
import { DEFAULT_PROFILE, type PlayerProfile } from './engine/shotModels';

export type ProfiledRole = 'hitter' | 'opponent' | 'opponent2';
export type Profiles = Record<ProfiledRole, PlayerProfile>;
export const DEFAULT_PROFILES: Profiles = { hitter: DEFAULT_PROFILE, opponent: DEFAULT_PROFILE, opponent2: DEFAULT_PROFILE };

export type Players = Record<PlayerRole, Vec2>;

// Singles default: crosscourt forehand rally — you in your forehand corner, opponent in the diagonal corner.
// Doubles default: one-up one-back on both sides, rallying crosscourt between the baseliners.
export const DEFAULT_PLAYERS: Record<CourtFormat, Players> = {
  singles: {
    hitter: { x: 2.6, y: -12.2 },
    partner: { x: -2.3, y: -3.3 },
    opponent: { x: -2.4, y: 12.3 },
    opponent2: { x: 2.3, y: 3.3 },
  },
  doubles: {
    hitter: { x: 2.8, y: -12.2 },
    partner: { x: -2.3, y: -3.3 },
    opponent: { x: -2.8, y: 12.2 },
    opponent2: { x: 2.3, y: 3.3 },
  },
};

/** Tabs: Today (home), Explore (sandbox), Train, Match (play) and Progress (log). */
export type AppView = 'today' | 'sandbox' | 'train' | 'play' | 'log';
export const APP_VIEWS: AppView[] = ['today', 'sandbox', 'train', 'play', 'log'];
/** Train skills: the live trainers plus pattern drills. */
export type TrainSkill = 'place' | 'choice' | 'patterns';
export const TRAIN_SKILLS: TrainSkill[] = ['place', 'choice', 'patterns'];
export type Detail = 'coach' | 'analyst';
